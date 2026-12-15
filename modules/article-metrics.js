window.NOC=window.NOC||{};
NOC.ArticleMetrics=(()=>{
 const norm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  function classify(r,articleById){
   const explicit=norm(r.tipo_articulo_web);
   if(explicit==='ropa'||explicit==='complementos')return explicit;
   const type=norm(articleById.get(String(r.articulo_id))?.tipo_articulo);
   if(type==='ropa')return 'ropa';
   if(type==='complementos'||type==='complemento')return 'complementos';
   const d=norm(r.descripcion);
   if(/(?:^|\b)(calc(?:etin|\.)|calcetines|panuelo|panuelos|collar|collares|pulsera|bolso|gorra|pendiente|accesorio|bufanda|cinturon)(?:\b|\.)/.test(d))return 'complementos';
   if(/^(cami(?:seta|sa|\.)?\b|sud(?:adera|\.)?\b|vest(?:ido|\.)?\b|blazer\b|short\b|pantalon\b|jersey\b|falda\b|chaqueta\b|abrigo\b|top\b|camisa\b)/.test(d))return 'ropa';
   return null;
  }
 function quantity(r){const q=Number(r.cantidad||0);return Number(r.precio_unitario||0)<0?-Math.abs(q):q;}
 return {classify,quantity};
})();
