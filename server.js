const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const DATA = path.join(__dirname, "data", "store.json");
const PUBLIC = path.join(__dirname, "public");
const PORT = process.env.PORT || 3000;

function load() {
  try { return JSON.parse(fs.readFileSync(DATA, "utf8")); }
  catch { return { menu: [], orders: [] }; }
}
function save(db) {
  fs.mkdirSync(path.dirname(DATA), { recursive: true });
  fs.writeFileSync(DATA, JSON.stringify(db, null, 2));
}
function send(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control":"no-store" });
  res.end(JSON.stringify(data));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => { raw += chunk; if (raw.length > 1e6) reject(new Error("Request too large")); });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); }
      catch { reject(new Error("Invalid JSON body")); }
    });
    req.on("error", reject);
  });
}
function staticFile(req, res) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname); }
  catch { res.writeHead(400); return res.end("Bad request"); }
  if (pathname === "/") pathname = "/index.html";
  const file = path.resolve(PUBLIC, "." + pathname);
  if (!file.startsWith(path.resolve(PUBLIC) + path.sep)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    const ext = path.extname(file);
    const types = {".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".svg":"image/svg+xml"};
    res.writeHead(200, {"Content-Type":types[ext] || "application/octet-stream"});
    res.end(data);
  });
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  if (p.startsWith("/api/")) {
    const db = load();
    try {
      if (req.method === "GET" && p === "/api/health") return send(res,200,{ok:true,service:"CanteenFlow API"});
      if (req.method === "GET" && p === "/api/dashboard") {
        const today = new Date().toDateString();
        const todays = db.orders.filter(o => new Date(o.createdAt).toDateString() === today);
        return send(res,200,{menuCount:db.menu.length,orderCount:todays.length,revenue:todays.reduce((s,o)=>s+o.total,0),pending:db.orders.filter(o=>["Placed","Preparing"].includes(o.status)).length,ready:db.orders.filter(o=>o.status==="Ready").length});
      }
      if (req.method === "GET" && p === "/api/menu") {
        const q=(url.searchParams.get("q")||"").toLowerCase();
        const category=url.searchParams.get("category")||"All";
        return send(res,200,db.menu.filter(x=>(!q || (x.name+" "+x.description).toLowerCase().includes(q)) && (category==="All" || x.category===category)));
      }
      if (req.method === "POST" && p === "/api/menu") {
        const b=await body(req);
        if (!b.name || !b.category || !Number.isFinite(Number(b.price)) || Number(b.price)<=0) return send(res,400,{error:"Enter a name, category and valid price."});
        const item={id:crypto.randomUUID(),name:String(b.name).trim(),category:String(b.category),price:Number(b.price),description:String(b.description||"").trim(),available:true};
        db.menu.unshift(item); save(db); return send(res,201,item);
      }
      const menuMatch=p.match(/^\/api\/menu\/([^/]+)$/);
      if (menuMatch && req.method==="PATCH") {
        const item=db.menu.find(x=>x.id===menuMatch[1]); if(!item) return send(res,404,{error:"Menu item not found"});
        const b=await body(req);
        if (b.name!==undefined) item.name=String(b.name).trim();
        if (b.price!==undefined) { if(!Number.isFinite(Number(b.price))||Number(b.price)<=0) return send(res,400,{error:"Price must be greater than zero"}); item.price=Number(b.price); }
        if (b.available!==undefined) item.available=!!b.available;
        if (b.description!==undefined) item.description=String(b.description);
        save(db); return send(res,200,item);
      }
      if (req.method==="POST" && p==="/api/orders") {
        const b=await body(req);
        if(!String(b.customer||"").trim() || !Array.isArray(b.items)||!b.items.length) return send(res,400,{error:"Customer name and at least one item are required."});
        const items=[];
        for(const line of b.items) {
          const m=db.menu.find(x=>x.id===line.menuId);
          const qty=Number(line.quantity);
          if(!m||!m.available||!Number.isInteger(qty)||qty<1||qty>20) return send(res,400,{error:"One or more items are unavailable or have an invalid quantity."});
          items.push({menuId:m.id,name:m.name,price:m.price,quantity:qty});
        }
        const order={id:"CF"+Date.now().toString().slice(-8),customer:String(b.customer).trim(),phone:String(b.phone||"").trim(),items,total:items.reduce((s,x)=>s+x.price*x.quantity,0),status:"Placed",createdAt:new Date().toISOString()};
        db.orders.unshift(order); save(db); return send(res,201,order);
      }
      if (req.method==="GET" && p==="/api/orders") {
        const status=url.searchParams.get("status")||"All", q=(url.searchParams.get("q")||"").toLowerCase();
        return send(res,200,db.orders.filter(o=>(status==="All"||o.status===status)&&(!q||(o.id+" "+o.customer+" "+o.phone).toLowerCase().includes(q))));
      }
      const orderMatch=p.match(/^\/api\/orders\/([^/]+)$/);
      if(orderMatch && req.method==="PATCH") {
        const order=db.orders.find(x=>x.id===orderMatch[1]); if(!order) return send(res,404,{error:"Order not found"});
        const b=await body(req), allowed=["Placed","Preparing","Ready","Completed","Cancelled"];
        if(!allowed.includes(b.status)) return send(res,400,{error:"Invalid order status"});
        order.status=b.status; save(db); return send(res,200,order);
      }
      return send(res,404,{error:"API route not found"});
    } catch(e) { return send(res,400,{error:e.message||"Request failed"}); }
  }
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405); return res.end("Method not allowed"); }
  staticFile(req,res);
});
server.listen(PORT,()=>console.log(`CanteenFlow running at http://localhost:${PORT}`));
