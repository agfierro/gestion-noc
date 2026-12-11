window.NOC=window.NOC||{};
NOC.API=(()=>{
  let client;
  function init(){
    const c=window.APP_CONFIG||{};
    if(!c.SUPABASE_URL||!c.SUPABASE_ANON_KEY)throw new Error("Falta configurar Supabase.");
    client=supabase.createClient(c.SUPABASE_URL,c.SUPABASE_ANON_KEY);
    return client;
  }
  function db(){if(!client)init();return client}
  async function pages(build,size=500){
    const out=[];
    for(let offset=0;;offset+=size){
      const {data,error}=await build().range(offset,offset+size-1);
      if(error)throw error;
      const batch=data||[];out.push(...batch);
      if(batch.length<size)return out;
    }
  }
  async function list(table,opts={}){
    const build=()=>{
      let q=db().from(table).select(opts.select||"*");
      if(opts.eq)Object.entries(opts.eq).forEach(([k,v])=>q=q.eq(k,v));
      if(opts.order)q=q.order(opts.order,{ascending:opts.ascending??false});
      if(opts.order!=="id")q=q.order("id",{ascending:true});
      return q;
    };
    if(opts.limit){const {data,error}=await build().limit(opts.limit);if(error)throw error;return data||[];}
    return pages(build);
  }
  async function one(table,id,select="*"){const {data,error}=await db().from(table).select(select).eq("id",id).single();if(error)throw error;return data}
  async function insert(table,row){const {data,error}=await db().from(table).insert(row).select().single();if(error)throw error;return data}
  async function update(table,id,row){const {data,error}=await db().from(table).update(row).eq("id",id).select().single();if(error)throw error;return data}
  async function remove(table,id){const {error}=await db().from(table).delete().eq("id",id);if(error)throw error}
  async function rpc(fn,params={}){const {data,error}=await db().rpc(fn,params);if(error)throw error;return data}
  return{init,db,list,pages,one,insert,update,remove,rpc};
})();
