const GAME_ORIGIN='https://froggybella.github.io';

function reply(data,status=200,extra={}){
  return Response.json(data,{status,headers:{
    'Access-Control-Allow-Origin':GAME_ORIGIN,
    'Cache-Control':'no-store',
    'X-Content-Type-Options':'nosniff',
    ...extra
  }});
}

export default {
  async fetch(request,{DB}){
    const {pathname}=new URL(request.url);
    const origin=request.headers.get('Origin');
    if(origin&&origin!==GAME_ORIGIN)return reply({error:'Origin not allowed'},403);
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{
      'Access-Control-Allow-Origin':GAME_ORIGIN,
      'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':'Content-Type',
      'Access-Control-Max-Age':'600'
    }});
    try{
      if(request.method==='GET'&&pathname==='/stats'){
        const [totals,leaderboard]=await DB.batch([
          DB.prepare('SELECT COALESCE(SUM(count),0) AS visits FROM daily_visits'),
          DB.prepare('SELECT name, cleared, ms, coins FROM scores ORDER BY cleared DESC, ms ASC, coins DESC, name COLLATE NOCASE ASC LIMIT 25')
        ]);
        return reply({visits:Number(totals.results[0]?.visits??0),scores:leaderboard.results});
      }
      if(request.method!=='POST'||!['/visit','/score'].includes(pathname))return reply({error:'Not found'},404);
      if(origin!==GAME_ORIGIN||!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))return reply({error:'Browser game origin required'},403);
      if(pathname==='/visit'){
        const day=new Date().toISOString().slice(0,10);
        await DB.prepare('INSERT INTO daily_visits(day,count) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET count=count+1').bind(day).run();
        return reply({ok:true});
      }
      const contentLength=Number(request.headers.get('Content-Length'));
      if(contentLength>1024)return reply({error:'Score record too large'},413);
      let data;
      try{
        const reader=request.body?.getReader(); if(!reader)throw Error();
        let str='',size=0;const decoder=new TextDecoder();
        while(true){
          const {done,value}=await reader.read();if(done)break;
          size+=value.byteLength;if(size>1024){await reader.cancel();return reply({error:'Score record too large'},413)}
          str+=decoder.decode(value,{stream:true});
        }
        data=JSON.parse(str+decoder.decode());
        if(!data||typeof data!=='object'||Array.isArray(data))throw Error();
      }catch{return reply({error:'Invalid score record'},400)}
      const {id,name,cleared,ms,coins}=data;
      if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
        ||typeof name!=='string'||name!==name.trim()||!name.length||name.length>30||/[\u0000-\u001f\u007f]/u.test(name)
        ||!Number.isInteger(cleared)||cleared<1||cleared>5||!Number.isFinite(ms)||ms<5000||ms>86400000
        ||!Number.isSafeInteger(coins)||coins<9||coins>1000000)return reply({error:'Invalid score record'},400);
      const profile=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(id))))
        .map(b=>b.toString(16).padStart(2,'0')).join('');
      await DB.prepare(`INSERT INTO scores(profile, name, cleared, ms, coins) VALUES(?,?,?,?,?)
        ON CONFLICT(profile) DO UPDATE SET
        name=excluded.name,
        ms=CASE WHEN excluded.cleared>scores.cleared THEN excluded.ms WHEN excluded.cleared=scores.cleared THEN MIN(scores.ms,excluded.ms) ELSE scores.ms END,
        cleared=MAX(scores.cleared,excluded.cleared),
        coins=MAX(scores.coins,excluded.coins)`).bind(profile,name,cleared,Math.round(ms),coins).run();
      return reply({ok:true});
    }catch{return reply({error:'Records temporarily unavailable'},503)}
  }
};
