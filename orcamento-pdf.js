/* Orçamento em PDF. Campo vazio não aparece. */
function orcTotais(o){
  const r=n=>Math.round((n+1e-9)*100)/100;
  const sub=r(o.itens.reduce((s,i)=>s+r(i.qtd*i.preco),0)), desc=r(o.desconto||0), base=r(sub-desc), imp=r(base*(o.taxa||0)/100), total=r(base+imp);
  return {sub,desc,imp,total,parcela:o.parcelas>1?r(total/o.parcelas):0};
}
const brl=n=>'R$ '+n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
function orcPDF(o){
  const {jsPDF}=window.jspdf, d=new jsPDF({unit:'mm',format:'a4',compress:true});
  const AZUL=[24,58,110],TINTA=[38,44,54],CINZA=[104,112,124],LINHA=[205,213,224],FUNDO=[243,246,250];
  const L=14,R=196,CX=62,W=210,PB=20, t=orcTotais(o);
  const T=v=>String(v??'').replace(/[–—]/g,'-').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[^\x00-\xFF]/g,'');
  const f=(s,b,c)=>{d.setFont('helvetica',b?'bold':'normal');d.setFontSize(s);d.setTextColor(...c)};
  const ln=(x1,y,x2,w=.25,c=LINHA)=>{d.setDrawColor(...c);d.setLineWidth(w);d.line(x1,y,x2,y)};
  d.setProperties({title:T(o.numero+' - '+o.cliente.nome),creator:o.empresa.nome});
  let y=19; f(13.5,1,TINTA); d.splitTextToSize(T(o.titulo),R-L).forEach(s=>{d.text(s,L,y);y+=6});
  y+=.5; f(10.5,1,AZUL); d.text(T(o.empresa.nome),L,y); y+=5;
  f(8,0,CINZA);
  const e=[[o.empresa.cnpj&&'CNPJ '+o.empresa.cnpj,o.empresa.tel&&'Telefone '+o.empresa.tel,o.empresa.email].filter(Boolean).join('   |   '),o.empresa.end].filter(Boolean);
  e.forEach(s=>{d.splitTextToSize(T(s),R-L).forEach(q=>{d.text(q,L,y);y+=3.6})});
  ln(L,y,R,.7); y+=6; const topo=y;
  /* coluna do cliente */
  const PX=3, LQ=CX-4-L, cli=[['CLIENTE',o.cliente.nome],['CNPJ',o.cliente.cnpj],['CONTATO',o.cliente.contato],['ENDEREÇO',o.cliente.end],['CIDADE / ESTADO / CEP',o.cliente.cid],['TELEFONE',o.cliente.tel],['E-MAIL',o.cliente.email],
   ['ORÇAMENTO Nº',o.numero],['DATA',o.data],['VALIDADE DA PROPOSTA',o.validade],['DATA DE PAGAMENTO',o.pagamento]].filter(x=>x[1]);
  f(7,0,TINTA); cli.forEach(x=>x[1]=d.splitTextToSize(T(x[1]),LQ-2*PX-.8));
  const hq=cli.reduce((a,x)=>a+2.7+x[1].length*2.75+1.1,0)+3.6;
  d.setFillColor(236,238,241); d.rect(L,topo-3,LQ,hq,'F');
  let yc=topo+1.4;
  cli.forEach(([k,v])=>{f(6.2,1,AZUL);d.text(k,L+PX,yc);yc+=2.7;f(7,0,TINTA);v.forEach(q=>{d.text(q,L+PX,yc);yc+=2.75});yc+=1.1});
  yc=topo-3+hq+2;
  /* itens */
  const k=3;
  d.autoTable({startY:topo-3,margin:{left:CX,right:W-R,top:18,bottom:PB},theme:'plain',rowPageBreak:'avoid',
    head:[['ITEM','QTD.','DESCRIÇÃO','PREÇO UNITÁRIO','MONTANTE']],
    body:o.itens.map((i,n)=>[String(n+1),i.qtd.toLocaleString('pt-BR'),T(i.desc),brl(i.preco),brl(Math.round(i.qtd*i.preco*100)/100)]),
    styles:{font:'helvetica',fontSize:8,textColor:TINTA,cellPadding:{top:1.5,bottom:1.5,left:1.8,right:1.8},valign:'middle'},
    headStyles:{fontSize:6.8,textColor:AZUL,fontStyle:'bold',fillColor:FUNDO},
    columnStyles:{0:{halign:'center',cellWidth:11,fontStyle:'bold',textColor:AZUL},1:{halign:'center',cellWidth:12},[k]:{halign:'right',cellWidth:26},[k+1]:{halign:'right',cellWidth:29,fontStyle:'bold'}},
    didParseCell:c=>{if(c.section==='head'){const n=c.column.index;c.cell.styles.halign=n<2?'center':n>=k?'right':'left'}},
    didDrawCell:c=>{ln(c.cell.x,c.cell.y+c.cell.height,c.cell.x+c.cell.width)}});
  y=d.lastAutoTable.finalY+5; const pg=d.getNumberOfPages(); const cabe=h=>{if(y+h>297-PB){d.addPage();y=20}};
  /* totais */
  const tt=[['SUBTOTAL',brl(t.sub)]]; if(t.desc)tt.push(['DESCONTO','- '+brl(t.desc)]);
  if(o.taxa)tt.push([`IMPOSTO (${o.taxa.toLocaleString('pt-BR',{minimumFractionDigits:2})}%)`,brl(t.imp)]);
  cabe(tt.length*6+20);
  tt.forEach(([k,v])=>{f(7.2,0,CINZA);d.text(k,122,y);f(8,0,TINTA);d.text(v,R-1.8,y,{align:'right'});ln(120,y+1.5,R);y+=5});
  d.setFillColor(...AZUL);d.rect(120,y-3.5,R-120,7.6,'F');f(9,1,[255,255,255]);d.text('TOTAL',122,y+1.5);f(11,1,[255,255,255]);d.text(brl(t.total),R-1.8,y+1.6,{align:'right'});y+=8.2;
  if(t.parcela){f(8,1,TINTA);d.text(`Parcela mensal: ${o.parcelas}x de ${brl(t.parcela)}`,R-1.8,y,{align:'right'});y+=5}
  if(d.getNumberOfPages()===1) y=Math.max(y,yc);
  /* condições e atividades */
  /* Largura real, letra a letra: a medida do jsPDF desconta o kerning, que o PDF não aplica */
  const larg=t=>[...t].reduce((a,c)=>a+d.getStringUnitWidth(c),0)*8*.352778;
  const quebra=(t,w)=>{const L=[];let c=[];t.split(/\s+/).filter(Boolean).forEach(p=>{if(c.length&&larg([...c,p].join(' '))>w){L.push(c);c=[p]}else c.push(p)});if(c.length)L.push(c);return L};
  const LH=3.35, just=(L,x,w)=>L.forEach((c,i)=>{const yy=y+i*LH;if(i===L.length-1||c.length<2){d.text(c.join(' '),x,yy);return}
    const e=(w-c.reduce((a,p)=>a+larg(p),0))/(c.length-1);let q=x;c.forEach(p=>{d.text(p,q,yy);q+=larg(p)+e})});
  const titulo=t=>{y+=3; cabe(20); f(8.2,1,AZUL); d.text(t,L,y); y+=1.6; ln(L,y,R,.5); y+=3.9};
  const bloco=(tit,arr)=>{ if(!arr.length)return; titulo(tit);
    arr.forEach(s=>{f(8,0,TINTA);const q=T(s).split('\n').map(p=>quebra(p,R-L)).filter(p=>p.length);cabe(q.flat().length*LH+2);f(8,0,TINTA);q.forEach(p=>{just(p,L,R-L);y+=p.length*LH});ln(L,y-1.1,R);y+=2.7}) };
  bloco('ESTA PROPOSTA INCLUI AS SEGUINTES CONDIÇÕES',o.condicoes);
  const ex=o.itens.map((i,n)=>[n+1,i]).filter(([,i])=>i.ativ);
  if(ex.length){ titulo('ATIVIDADES A SEREM EXECUTADAS'); const X=L+7,WX=R-X;
    ex.forEach(([n,i])=>{f(8,1,AZUL);const a=d.splitTextToSize(T(i.desc),WX);f(8,0,TINTA);const q=T(i.ativ).split('\n').map(p=>quebra(p,WX)).filter(p=>p.length);cabe((a.length+q.flat().length)*LH+3);
      f(8,1,AZUL);d.text(String(n),L,y);d.text(a,X,y,{lineHeightFactor:LH/(8*.352778)});y+=a.length*LH;f(8,0,TINTA);q.forEach(p=>{just(p,X,WX);y+=p.length*LH});ln(L,y-1.1,R);y+=2.7}) }
  bloco('INFORMAÇÕES GERAIS',o.atividades);
  const n=d.getNumberOfPages(); for(let i=1;i<=n;i++){d.setPage(i);ln(L,284,R);f(7,0,CINZA);d.text(T(`${o.empresa.nome}  |  ${o.numero}`),L,288.5);d.text(`Página ${i} de ${n}`,R,288.5,{align:'right'})}
  return d;
}
