(function () {
  "use strict";
  var STORAGE_KEY = "grill_smart_web_v1";
  var TEST_STORAGE_KEY = "grill_smart_web_test_v1";
  var isTestMode = false;
  try { isTestMode = sessionStorage.getItem("grill_smart_test_mode") === "1"; } catch (sessionError) {}
  function activeStorageKey(){ return isTestMode ? TEST_STORAGE_KEY : STORAGE_KEY; }
  var activeCategory = "الكل";
  var activeOrderType = "takeaway";
  var cart = [];
  var currentReceiptId = null;
  var toastTimer = null;
  var activeWasteFilter = "all";
  var activeWasteSort = {key:"createdAt",direction:"desc"};

  var DEFAULT_PRODUCTS = [
    {id:"g001",name:"وجبة كفتة مشوية",category:"وجبات",unit:"وجبة",price:120,offerPrice:null,active:true,emoji:"🍢"},
    {id:"g002",name:"وجبة شيش طاووق",category:"وجبات",unit:"وجبة",price:135,offerPrice:null,active:true,emoji:"🍗"},
    {id:"g003",name:"ربع فرخة مشوية",category:"فراخ",unit:"وجبة",price:110,offerPrice:null,active:true,emoji:"🍗"},
    {id:"g004",name:"نصف فرخة مشوية",category:"فراخ",unit:"وجبة",price:205,offerPrice:null,active:true,emoji:"🍗"},
    {id:"g005",name:"فرخة مشوية كاملة",category:"فراخ",unit:"فرخة",price:390,offerPrice:null,active:true,emoji:"🔥"},
    {id:"g006",name:"كفتة ساندوتش",category:"سندوتشات",unit:"ساندوتش",price:65,offerPrice:null,active:true,emoji:"🥙"},
    {id:"g007",name:"شيش طاووق ساندوتش",category:"سندوتشات",unit:"ساندوتش",price:75,offerPrice:null,active:true,emoji:"🥙"},
    {id:"g008",name:"أرز بسمتي",category:"إضافات",unit:"طبق",price:35,offerPrice:null,active:true,emoji:"🍚"},
    {id:"g009",name:"طحينة",category:"إضافات",unit:"علبة",price:15,offerPrice:null,active:true,emoji:"🥣"},
    {id:"g010",name:"سلطة خضراء",category:"إضافات",unit:"طبق",price:25,offerPrice:null,active:true,emoji:"🥗"},
    {id:"g011",name:"مياه معدنية",category:"مشروبات",unit:"زجاجة",price:12,offerPrice:null,active:true,emoji:"💧"},
    {id:"g012",name:"كانز",category:"مشروبات",unit:"علبة",price:20,offerPrice:null,active:true,emoji:"🥤"}
  ];

  function freshState() {
    return {
      version: 2,
      products: DEFAULT_PRODUCTS.map(function (p) { return Object.assign({}, p); }),
      orders: [], inventory: [], stockMovements: [], recipes: [], suppliers: [], purchases: [],
      treasuryMovements: [], shifts: [], customers: [], salesReturns: [], stockBatches: [], wasteRecords: [],
      settings: {restaurantName:"مشويات سمارت",restaurantPhone:"",receiptFooter:"شكرًا لزيارتكم… نورتونا",deliveryFee:0,cardSize:"comfortable"},
      dismissedFirstRun: false,
      starterCatalogSeeded: false
    };
  }

  function loadState(key) {
    var targetKey=key||activeStorageKey();
    try {
      var raw=localStorage.getItem(targetKey); if(!raw)return freshState();
      var parsed=JSON.parse(raw);
      if(!parsed||!Array.isArray(parsed.products)||!Array.isArray(parsed.orders)||(parsed.version!==1&&parsed.version!==2))return freshState();
      var defaults=freshState(), oldVersion=parsed.version;
      ["products","orders","inventory","stockMovements","recipes","suppliers","purchases","treasuryMovements","shifts","customers","salesReturns","stockBatches","wasteRecords"].forEach(function(k){if(!Array.isArray(parsed[k]))parsed[k]=defaults[k];});
      parsed.settings=Object.assign(defaults.settings,parsed.settings||{});parsed.version=2;
      parsed.orders.forEach(function(o){if(typeof o.cogs!=="number")o.cogs=0;if(!Array.isArray(o.stockLines))o.stockLines=[];});
      if(oldVersion!==2){try{localStorage.setItem(targetKey,JSON.stringify(parsed));}catch(migrationError){console.error("Migration save failed",migrationError);}}
      return parsed;
    } catch(err){console.error("Could not load local data",err);return freshState();}
  }
  var state=loadState();
  function saveState() {
    try{state.version=2;localStorage.setItem(activeStorageKey(),JSON.stringify(state));return true;}
    catch(err){showToast("تعذر حفظ البيانات. مساحة المتصفح قد تكون ممتلئة.",true);console.error(err);return false;}
  }
  function seedStarterCatalog(){
    if(isTestMode||state.starterCatalogSeeded)return;
    if(!state.inventory.length&&!state.recipes.length){
      var starterItems=[
        ["raw-beef","لحم مفروم بلدي","كجم",0,0],["raw-chicken","صدور فراخ","كجم",0,0],
        ["raw-whole-chicken","فرخة كاملة","قطعة",0,0],["raw-rice","أرز بسمتي","كجم",0,0],
        ["raw-tahini","طحينة","كجم",0,0],["raw-tomato","طماطم","كجم",0,0],
        ["raw-cucumber","خيار","كجم",0,0],["raw-onion","بصل","كجم",0,0],
        ["raw-parsley","بقدونس","كجم",0,0],["raw-bread","عيش/خبز","قطعة",0,0],
        ["raw-oil","زيت","كجم",0,0],["raw-lemon","ليمون","كجم",0,0],
        ["raw-spices","خلطة توابل مشويات","كجم",0,0],["raw-charcoal","فحم","كجم",0,0],
        ["raw-water","مياه معدنية","قطعة",0,0],["raw-soda","كانز مشروبات","علبة",0,0],
        ["raw-yogurt","زبادي تتبيلة","كجم",0,0],["raw-garlic","ثوم","كجم",0,0]
      ];
      state.inventory=starterItems.map(function(x){return {id:x[0],name:x[1],unit:x[2],stock:x[3],minStock:0,unitCost:x[4]};});
      var recipes=[
        ["g001",[["raw-beef",.25],["raw-spices",.01],["raw-onion",.03],["raw-charcoal",.02]]],
        ["g002",[["raw-chicken",.22],["raw-yogurt",.03],["raw-spices",.01],["raw-oil",.01],["raw-charcoal",.02]]],
        ["g003",[["raw-whole-chicken",.25],["raw-spices",.02],["raw-charcoal",.03]]],
        ["g004",[["raw-whole-chicken",.5],["raw-spices",.03],["raw-charcoal",.05]]],
        ["g005",[["raw-whole-chicken",1],["raw-spices",.05],["raw-charcoal",.08]]],
        ["g006",[["raw-beef",.15],["raw-bread",1],["raw-onion",.02],["raw-spices",.008],["raw-charcoal",.01]]],
        ["g007",[["raw-chicken",.15],["raw-bread",1],["raw-yogurt",.02],["raw-spices",.008],["raw-charcoal",.01]]],
        ["g008",[["raw-rice",.18],["raw-oil",.01]]],
        ["g009",[["raw-tahini",.05],["raw-lemon",.005],["raw-garlic",.003]]],
        ["g010",[["raw-tomato",.08],["raw-cucumber",.05],["raw-onion",.02],["raw-parsley",.005],["raw-lemon",.005]]],
        ["g011",[["raw-water",1]]],
        ["g012",[["raw-soda",1]]]
      ];
      state.recipes=recipes.map(function(r){return {id:"starter-"+r[0],productId:r[0],lines:r[1].map(function(l){return {inventoryId:l[0],qty:l[1]};})};});
    }
    state.starterCatalogSeeded=true;
    saveState();
  }
  seedStarterCatalog();

  function $(id) { return document.getElementById(id); }
  function money(value) { return (Number(value) || 0).toFixed(2); }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g,function(ch){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch];});
  }
  function dayKey(date) {
    var d = date || new Date();
    return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  }
  function timeText(value) { return new Date(value).toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"}); }
  function dateText(value) { return new Date(value).toLocaleDateString("ar-EG"); }
  function showToast(message,isError) {
    var el=$("toast"); if(!el)return;
    el.textContent=message; el.classList.remove("hidden","error"); if(isError)el.classList.add("error");
    clearTimeout(toastTimer); toastTimer=setTimeout(function(){el.classList.add("hidden");},3000);
  }
  function orderTypeLabel(value) { return value==="dinein"?"محلي":value==="delivery"?"توصيل":"سفري"; }
  function paymentLabel(value) { return ({cash:"نقدي",card:"بطاقة",wallet:"محفظة إلكترونية",other:"أخرى"})[value]||"نقدي"; }
  function statusLabel(value) { return ({new:"جديد",preparing:"قيد التجهيز",ready:"جاهز",delivered:"تم التسليم",cancelled:"ملغي",returned:"مرتجع"})[value]||value; }
  function statusClass(value) { return "status-"+(["new","preparing","ready","delivered","cancelled","returned"].indexOf(value)>=0?value:"new"); }
  function statusBadge(value) { return '<span class="status-pill '+statusClass(value)+'">'+escapeHtml(statusLabel(value))+'</span>'; }
  function dailyOrders() { var today=dayKey(); return state.orders.filter(function(o){return o.dayKey===today;}); }
  function nextOrderNo() { return dailyOrders().reduce(function(max,o){return Math.max(max,Number(o.orderNo)||0);},0)+1; }
  function subtotal() { return cart.reduce(function(sum,item){return sum+item.unitPrice*item.qty;},0); }
  function discountValue() { var amount=$("discountInput")?Math.max(0,Number($("discountInput").value)||0):0; return Math.min(amount,subtotal()); }
  function deliveryFee() { return activeOrderType==="delivery"?Math.max(0,Number(state.settings.deliveryFee)||0):0; }
  function totalValue() { return Math.max(0,subtotal()-discountValue()+deliveryFee()); }

  function switchView(view) {
    var names={pos:"الكاشير",orders:"سجل الطلبات",kitchen:"شاشة المطبخ",prep:"صفحة التحضير",menu:"الأصناف والعروض",reports:"التقارير",settings:"الإعدادات",inventory:"المخزون والخامات",waste:"التوالف والخسائر",recipes:"وصفات الأصناف",purchases:"الموردون والمشتريات",shifts:"الورديات والخزينة",customers:"العملاء"};
    document.querySelectorAll("[data-view-section]").forEach(function(el){el.classList.toggle("active",el.id==="view-"+view);});
    document.querySelectorAll(".nav-link").forEach(function(el){el.classList.toggle("active",el.getAttribute("data-view")===view);});
    $("pageTitle").textContent=names[view]||"مشويات سمارت"; $("sidebar").classList.remove("open");
    if(view==="orders")renderOrders(); if(view==="kitchen")renderKitchen(); if(view==="prep")renderPrep(); if(view==="menu")renderMenu(); if(view==="reports")renderReports(); if(view==="settings")renderSettings(); if(view==="inventory")renderInventory(); if(view==="waste")renderWaste(); if(view==="recipes")renderRecipes(); if(view==="purchases")renderPurchases(); if(view==="shifts")renderShifts(); if(view==="customers")renderCustomers();
  }

  function renderCategories() {
    var categories=["الكل"].concat(Array.from(new Set(state.products.filter(function(p){return p.active!==false;}).map(function(p){return p.category;}))).sort());
    if(categories.indexOf(activeCategory)<0)activeCategory="الكل";
    $("categoryFilters").innerHTML=categories.map(function(category){return '<button type="button" class="'+(activeCategory===category?"active":"")+'" data-category="'+escapeHtml(category)+'">'+escapeHtml(category)+'</button>';}).join("");
  }
  function renderOfferStrip() {
    var offers=state.products.filter(function(p){return p.active!==false&&p.offerPrice!=null&&Number(p.offerPrice)>0&&Number(p.offerPrice)<Number(p.price);});
    $("offerStrip").innerHTML=offers.length?offers.map(function(p){var percent=Math.round((1-Number(p.offerPrice)/Number(p.price))*100);return '<span class="offer-chip"><strong>'+escapeHtml(p.name)+'</strong> خصم '+percent+'%</span>';}).join(""):'<span class="offer-chip">أضف سعر عرض لأي صنف من شاشة الأصناف ليظهر هنا</span>';
  }
  function renderProducts() {
    var query=($("productSearch").value||"").trim().toLowerCase();
    var products=state.products.filter(function(p){return p.active!==false&&(activeCategory==="الكل"||p.category===activeCategory)&&(!query||(p.name+" "+p.category).toLowerCase().indexOf(query)>=0);});
    $("productsGrid").innerHTML=products.map(function(p){
      var hasOffer=p.offerPrice!=null&&Number(p.offerPrice)>0&&Number(p.offerPrice)<Number(p.price);
      var price=hasOffer?Number(p.offerPrice):Number(p.price);
      return '<button class="product-card" type="button" data-add-product="'+escapeHtml(p.id)+'"><span class="product-symbol">'+escapeHtml(p.emoji||"🍢")+'</span><h3>'+escapeHtml(p.name)+'</h3><span class="product-unit">'+escapeHtml(p.unit||"وحدة")+'</span><span class="product-bottom"><span class="product-price">'+(hasOffer?'<del>'+money(p.price)+'</del>':'')+money(price)+' ج</span>'+(hasOffer?'<span class="product-offer-label">عرض</span>':'')+'<span class="product-add">＋</span></span></button>';
    }).join("");
    $("catalogEmpty").classList.toggle("hidden",products.length>0); applyCardSize();
  }
  function applyCardSize() {
    var grid=$("productsGrid"); grid.classList.remove("card-compact","card-large");
    if(state.settings.cardSize==="compact")grid.classList.add("card-compact");
    if(state.settings.cardSize==="large")grid.classList.add("card-large");
  }
  function addToCart(id) {
    var product=state.products.find(function(p){return p.id===id&&p.active!==false;}); if(!product)return;
    var hasOffer=product.offerPrice!=null&&Number(product.offerPrice)>0&&Number(product.offerPrice)<Number(product.price);
    var unitPrice=hasOffer?Number(product.offerPrice):Number(product.price);
    var found=cart.find(function(item){return item.id===id&&item.unitPrice===unitPrice;});
    if(found)found.qty+=1; else cart.push({id:product.id,name:product.name,qty:1,unit:product.unit||"وحدة",unitPrice:unitPrice});
    renderCart();
  }
  function renderCart() {
    var count=cart.reduce(function(sum,item){return sum+item.qty;},0); $("cartCount").textContent=count;
    $("cartItems").innerHTML=cart.length?cart.map(function(item,index){return '<div class="cart-item"><div><div class="cart-item-name">'+escapeHtml(item.name)+'</div><div class="cart-item-price">'+money(item.unitPrice)+' ج × '+item.qty+' = '+money(item.unitPrice*item.qty)+' ج</div></div><div><div class="qty-control"><button type="button" data-qty="-1" data-index="'+index+'">−</button><strong>'+item.qty+'</strong><button type="button" data-qty="1" data-index="'+index+'">+</button><button type="button" class="remove-item" data-remove="'+index+'" aria-label="حذف">×</button></div></div></div>';}).join(""):'<div class="cart-empty"><span>🧾</span><strong>الطلب لسه فاضي</strong><small>اختار أصناف من القائمة وابدأ الطلب</small></div>';
    $("cartSubtotal").textContent=money(subtotal())+" ج"; $("cartTotal").innerHTML=money(totalValue())+' <small>جنيه</small>';
    $("deliveryRow").classList.toggle("hidden",activeOrderType!=="delivery"); $("deliveryAmount").textContent=money(deliveryFee())+" ج";
    $("saveOrderBtn").disabled=cart.length===0;
  }
  function setOrderType(value) {
    activeOrderType=value;
    document.querySelectorAll("#orderTypeSwitch button").forEach(function(b){b.classList.toggle("selected",b.getAttribute("data-order-type")===value);});
    renderCart();
  }

  // Extended POS modules: inventory, recipes, purchases, suppliers, shifts, customers, returns.
  function uid(prefix){return prefix+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);}
  function shiftOpen(){return state.shifts.find(function(x){return !x.closedAt;})||null;}
  function phoneKey(v){var k=String(v||"").replace(/\D/g,"");if(k.indexOf("0020")===0)k=k.slice(2);if(k.indexOf("20")===0&&k.length===12)k="0"+k.slice(2);return k;}
  function inv(id){return state.inventory.find(function(x){return x.id===id;});}
  function recipeFor(id){return state.recipes.find(function(x){return x.productId===id;});}
  function recipeCost(r){return (r?r.lines:[]).reduce(function(s,l){var x=inv(l.inventoryId);return s+(x?Number(x.unitCost)*Number(l.qty):0);},0);}
  function stockLabel(t){return ({opening:"رصيد افتتاحي",receipt:"شراء / استلام",production_issue:"صرف إنتاج",waste:"هالك",waste_out:"توالف / خسائر",purchase_return:"مرتجع مشتريات",adjustment_in:"تسوية زيادة",adjustment_out:"تسوية عجز",stocktake:"جرد فعلي",sale:"خصم بيع تلقائي",cancel_return:"عكس إلغاء",sales_return:"مرتجع بيع"})[t]||t;}
  function treasuryLabel(t){return ({sale_cash:"مبيعات نقدية",expense:"مصروف تشغيلي",supplier_payment:"سداد مورد",additional_income:"إيراد إضافي",deposit:"إيداع",withdrawal:"سحب",purchase_payment:"شراء خامات نقدًا",sale_cancel:"عكس بيع ملغي",sale_refund:"رد مبيعات"})[t]||t;}
  function stockMove(id,type,delta,ref,note,cost){
    var x=inv(id),d=Number(delta);if(!x)throw new Error("الخامة غير موجودة.");
    if(!Number.isFinite(d)||Math.abs(d)<0.0000001)return;
    if(Number(x.stock)+d < -0.000001)throw new Error("الرصيد غير كافٍ للخامة: "+x.name);
    x.stock=Math.max(0,Number(x.stock)+d);
    state.stockMovements.unshift({id:uid("sm"),inventoryId:id,itemName:x.name,type:type,qtyDelta:d,balanceAfter:x.stock,unitCost:cost==null?x.unitCost:Number(cost),reference:ref||"",notes:note||"",createdAt:new Date().toISOString(),dayKey:dayKey()});
  }
  function saleStockPlan(items){
    var need={},lines=[],cogs=0;
    items.forEach(function(saleLine){
      var recipe=recipeFor(saleLine.id);if(!recipe)throw new Error("اربط وصفة للصنف أولًا قبل البيع: "+saleLine.name);
      (recipe.lines||[]).forEach(function(component){
        var x=inv(component.inventoryId);if(!x)throw new Error("مكوّن غير موجود في المخزون ضمن وصفة "+saleLine.name);
        var qty=Number(component.qty)*Number(saleLine.qty);
        if(qty<=0||!Number.isFinite(qty))throw new Error("كمية وصفة غير صحيحة.");
        if(!need[x.id])need[x.id]={item:x,qty:0};
        need[x.id].qty+=qty;
      });
    });
    Object.keys(need).forEach(function(id){
      var n=need[id];if(n.item.stock+0.000001<n.qty)throw new Error("رصيد "+n.item.name+" غير كافٍ. المتاح "+n.item.stock+" والمطلوب "+n.qty);
      lines.push({inventoryId:id,itemName:n.item.name,qty:n.qty,unitCost:Number(n.item.unitCost||0)});
      cogs+=n.qty*Number(n.item.unitCost||0);
    });
    return {cogs:cogs,stockLines:lines};
  }
  function consumeSale(order){
    (order.stockLines||[]).forEach(function(l){
      var batches=state.stockBatches.filter(function(b){return b.inventoryId===l.inventoryId&&Number(b.remainingQty)>0;}).sort(function(x,y){return (x.expiryDate||"9999-12-31").localeCompare(y.expiryDate||"9999-12-31");});
      var left=Number(l.qty),alloc=[];
      batches.forEach(function(b){if(left<=0)return;var take=Math.min(left,Number(b.remainingQty));if(take>0){b.remainingQty-=take;left-=take;alloc.push({batchId:b.id,qty:take});}});
      l.batchAllocations=alloc;
      stockMove(l.inventoryId,"sale",-l.qty,order.id,"خصم تلقائي للطلب "+order.orderNo,l.unitCost);
    });
  }
  function restoreSale(order,type,note,ratio){
    var factor=ratio==null?1:Math.max(0,Math.min(1,Number(ratio)));
    (order.stockLines||[]).forEach(function(l){
      if(!inv(l.inventoryId))return;
      var qty=Number(l.qty)*factor;
      (l.batchAllocations||[]).forEach(function(al){var b=state.stockBatches.find(function(x){return x.id===al.batchId;});if(b)b.remainingQty=Math.min(Number(b.qtyReceived),Number(b.remainingQty)+Number(al.qty)*factor);});
      stockMove(l.inventoryId,type,qty,order.id,note||"إعادة خامات الطلب "+order.orderNo,l.unitCost);
    });
    if(factor>=1)order.stockDeducted=false;
  }
  function cashMovement(type,amount,description,extra){
    var shift=shiftOpen();if(!shift)throw new Error("يجب فتح وردية قبل تسجيل حركة الخزينة.");
    var v=Number(amount);if(!Number.isFinite(v)||v<=0)throw new Error("المبلغ يجب أن يكون أكبر من صفر.");
    var incoming=["sale_cash","additional_income","deposit","supplier_refund"].indexOf(type)>=0;
    var data=extra||{};
    var m={id:uid("tm"),type:type,amount:v,signedAmount:incoming?v:-v,description:description||treasuryLabel(type),shiftId:shift.id,supplierId:data.supplierId||null,reference:data.reference||null,category:data.category||null,responsible:data.responsible||null,paymentChannel:"cash",createdAt:new Date().toISOString(),dayKey:dayKey()};
    state.treasuryMovements.unshift(m);return m;
  }
  function shiftExpected(shift){
    if(!shift)return 0;
    return Number(shift.openingCash||0)+state.treasuryMovements.filter(function(m){return m.shiftId===shift.id;}).reduce(function(s,m){return s+Number(m.signedAmount||0);},0);
  }
  function ensureCustomer(order){
    var key=phoneKey(order.customerPhone);if(!key)return null;
    var c=state.customers.find(function(x){return phoneKey(x.phone)===key;});
    if(!c){c={id:uid("cus"),name:order.customerName||"عميل",phone:order.customerPhone,addresses:[],createdAt:new Date().toISOString()};state.customers.push(c);}
    if(order.customerName)c.name=order.customerName;
    c.addresses=Array.isArray(c.addresses)?c.addresses:[];
    if(order.customerAddress&&c.addresses.indexOf(order.customerAddress)<0)c.addresses.push(order.customerAddress);
    order.customerId=c.id;return c;
  }
  function testDataSeed(){
    var d=freshState();
    d.inventory=[{id:"test-beef",name:"لحم مفروم (اختبار)",unit:"كجم",stock:20,minStock:3,unitCost:220},{id:"test-rice",name:"أرز (اختبار)",unit:"كجم",stock:15,minStock:2,unitCost:55},{id:"test-charcoal",name:"فحم (اختبار)",unit:"علبة",stock:10,minStock:2,unitCost:35}];
    d.recipes=[{id:"r-test1",productId:"g001",lines:[{inventoryId:"test-beef",qty:.25},{inventoryId:"test-charcoal",qty:.03}]},{id:"r-test2",productId:"g008",lines:[{inventoryId:"test-rice",qty:.18}]}];
    d.suppliers=[{id:"supplier-test",name:"مورد تجريبي",phone:"01000000000",address:"بيانات تجريبية",balance:0}];
    d.shifts=[{id:"shift-test",cashier:"كاشير اختبار",openingCash:300,openedAt:new Date().toISOString(),closedAt:null}];
    d.stockMovements=d.inventory.map(function(x){return {id:uid("sm"),inventoryId:x.id,itemName:x.name,type:"opening",qtyDelta:x.stock,balanceAfter:x.stock,unitCost:x.unitCost,reference:"TEST",notes:"رصيد اختبار منفصل",createdAt:new Date().toISOString(),dayKey:dayKey()};});
    return d;
  }
  function toggleTestMode(){
    if(!isTestMode){
      saveState();isTestMode=true;try{sessionStorage.setItem("grill_smart_test_mode","1");}catch(sessionError){}
      state=loadState(TEST_STORAGE_KEY);
      if(!localStorage.getItem(TEST_STORAGE_KEY)){state=testDataSeed();saveState();}
      cart=[];$("discountInput").value="0";renderAll();updateTestModeUI();
      showToast("وضع الاختبار منفصل تمامًا عن بيانات المطعم.");
    }else{
      saveState();isTestMode=false;try{sessionStorage.removeItem("grill_smart_test_mode");}catch(sessionError){}state=loadState(STORAGE_KEY);
      cart=[];$("discountInput").value="0";renderAll();updateTestModeUI();
      showToast("تم الرجوع إلى بيانات المطعم الفعلية.");
    }
  }
  function updateTestModeUI(){
    var text=isTestMode?"الخروج من الاختبار":"بيانات اختبار";
    ["testModeBtn","testDataSettingsBtn"].forEach(function(id){var e=$(id);if(e){e.textContent=text;e.classList.toggle("test-active",isTestMode);}});
  }
  function clearTestData(){
    if(!confirm("سيتم مسح بيانات الاختبار فقط دون لمس بيانات البيع الفعلية. متابعة؟"))return;
    localStorage.removeItem(TEST_STORAGE_KEY);
    if(isTestMode){state=freshState();saveState();renderAll();}
    showToast("تم مسح بيانات الاختبار.");
  }
  function renderInventory(){
    var total=state.inventory.reduce(function(s,x){return s+Number(x.stock)*Number(x.unitCost);},0);
    $("inventoryValue").textContent="قيمة المخزون: "+money(total)+" ج";
    var low=state.inventory.filter(function(x){return Number(x.stock)<=Number(x.minStock);});
    var unlinked=state.products.filter(function(p){return p.active!==false&&!recipeFor(p.id);}).length;
    var expiring=state.stockBatches.filter(function(b){return b.expiryDate&&Number(b.remainingQty)>0&&b.expiryDate<=dayKey(new Date(Date.now()+7*86400000));});$("inventoryWarnings").textContent=(low.length?low.length+" خامة عند حد التنبيه":"الأرصدة طبيعية")+(unlinked?" · "+unlinked+" صنف بلا وصفة — البيع متوقف لها":"")+(expiring.length?" · "+expiring.length+" دفعة صلاحيتها خلال 7 أيام أو منتهية":"");$("expiryBatchesBody").innerHTML=state.stockBatches.filter(function(b){return b.expiryDate&&Number(b.remainingQty)>0;}).sort(function(x,y){return x.expiryDate.localeCompare(y.expiryDate);}).map(function(b){var x=inv(b.inventoryId),days=Math.ceil((new Date(b.expiryDate+"T00:00:00")-new Date(dayKey()+"T00:00:00"))/86400000);return '<tr><td>'+escapeHtml(x?x.name:"خامة")+(b.supplierName?" · "+escapeHtml(b.supplierName):"")+"</td><td>"+escapeHtml(b.expiryDate)+"</td><td>"+Number(b.remainingQty).toFixed(3)+"</td><td>"+(days<0?"منتهي":days===0?"ينتهي اليوم":days+" يوم")+"</td></tr>";}).join("");
    $("inventoryEmpty").classList.toggle("hidden",state.inventory.length>0);
    $("inventoryTableBody").innerHTML=state.inventory.map(function(x){
      var isLow=Number(x.stock)<=Number(x.minStock);
      return '<tr><td><b>'+escapeHtml(x.name)+'</b></td><td>'+escapeHtml(x.unit)+'</td><td>'+Number(x.stock).toFixed(3)+'</td><td>'+Number(x.minStock).toFixed(3)+'</td><td>'+money(x.unitCost)+' ج</td><td>'+money(x.stock*x.unitCost)+' ج</td><td>'+(isLow?'<span class="status-pill status-cancelled">منخفض</span>':'<span class="status-pill status-ready">متاح</span>')+'</td><td><button class="mini-btn" data-edit-inventory="'+escapeHtml(x.id)+'">تعديل</button></td></tr>';
    }).join("");
    var opts='<option value="">اختر خامة</option>'+state.inventory.map(function(x){return '<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+' ('+escapeHtml(x.unit)+')</option>';}).join("");
    var movementOld=$("movementInventory").value;$("movementInventory").innerHTML=opts;$("movementInventory").value=movementOld;
    renderRecipes();
    document.querySelectorAll(".recipe-inventory,.purchase-inventory").forEach(function(select){var old=select.value;select.innerHTML='<option value="">اختر خامة</option>'+state.inventory.map(function(x){return '<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+'</option>';}).join("");select.value=old;});
    $("stockMovementsBody").innerHTML=state.stockMovements.slice(0,100).map(function(m){return '<tr><td>'+dateText(m.createdAt)+' '+timeText(m.createdAt)+'</td><td>'+escapeHtml(m.itemName)+'</td><td>'+stockLabel(m.type)+'</td><td>'+(m.qtyDelta>0?"+":"")+Number(m.qtyDelta).toFixed(3)+'</td><td>'+Number(m.balanceAfter).toFixed(3)+'</td><td>'+escapeHtml((m.reference||"")+" "+(m.notes||""))+'</td></tr>';}).join("");
  }
  function wasteReasonLabel(reason){
    return ({expiry:"انتهاء صلاحية",storage:"تلف تخزين / تبريد",prep:"حرق / خطأ تجهيز",spill:"انسكاب / كسر",customer_return:"مرتجع عميل غير صالح",inventory_diff:"فرق جرد / عجز",other:"أخرى"})[reason]||String(reason||"غير محدد");
  }
  function wasteReasonGroup(record){
    var value=String(record.reason||"").toLowerCase();
    if(value==="expiry"||value.indexOf("صلاحية")>=0||value.indexOf("انتهاء")>=0)return "expiry";
    if(value==="storage"||value.indexOf("تخزين")>=0||value.indexOf("تبريد")>=0)return "storage";
    if(value==="prep"||value.indexOf("حرق")>=0||value.indexOf("تجهيز")>=0)return "prep";
    return "other";
  }
  function wasteCost(record){
    return Number(record.cost!=null?record.cost:(Number(record.qty||0)*Number(record.unitCost||0)))||0;
  }
  function wasteDay(record){
    return record.dayKey||dayKey(new Date(record.createdAt||0));
  }
  function updateWasteEstimate(){
    var item=inv($("wasteInventory").value);
    var qty=Math.max(0,Number($("wasteQty").value)||0);
    var unitCost=item?Number(item.unitCost)||0:0;
    $("wasteUnitCost").textContent=money(unitCost)+" ج.م";
    $("wasteEstimatedCost").textContent=money(unitCost*qty)+" ج.م";
    $("wasteAvailableStock").textContent=item?"الرصيد الحالي: "+Number(item.stock).toFixed(3)+" "+(item.unit||""):"الرصيد الحالي: —";
    $("wasteAvailableStock").classList.toggle("waste-stock-warning",!!item&&qty>Number(item.stock)+0.000001);
  }
  function renderWaste(){
    var records=Array.isArray(state.wasteRecords)?state.wasteRecords:[];
    var today=dayKey(),cutoffDate=new Date();cutoffDate.setHours(0,0,0,0);cutoffDate.setDate(cutoffDate.getDate()-6);
    var cutoff=dayKey(cutoffDate);
    var total=records.reduce(function(sum,r){return sum+wasteCost(r);},0);
    var todayRecords=records.filter(function(r){return wasteDay(r)===today;});
    var todayTotal=todayRecords.reduce(function(sum,r){return sum+wasteCost(r);},0);
    var byItem={};
    records.forEach(function(r){var key=r.inventoryId||r.itemName||"unknown";if(!byItem[key])byItem[key]={name:r.itemName||"خامة",cost:0};byItem[key].cost+=wasteCost(r);});
    var highest=Object.keys(byItem).map(function(key){return byItem[key];}).sort(function(a,b){return b.cost-a.cost;})[0];
    $("wasteTotalLoss").textContent=money(total)+" ج.م";
    $("wasteRecordCount").textContent=String(records.length);
    $("wasteTodayLoss").textContent=money(todayTotal)+" ج.م";
    $("wasteHighestItem").textContent=highest?highest.name:"—";
    $("wasteHighestValue").textContent=highest?money(highest.cost)+" ج.م":"0.00 ج.م";
    var oldInventory=$("wasteInventory").value;
    $("wasteInventory").innerHTML='<option value="">اختر خامة</option>'+state.inventory.map(function(x){
      return '<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+' — الرصيد '+Number(x.stock).toFixed(3)+' '+escapeHtml(x.unit||"")+'</option>';
    }).join("");
    $("wasteInventory").value=oldInventory;
    var shift=shiftOpen();
    $("wasteRecordedBy").textContent="المسجّل: "+(shift&&shift.cashier?shift.cashier:"مدير النظام");
    updateWasteEstimate();
    var filtered=records.filter(function(r){
      var date=wasteDay(r);
      if(activeWasteFilter==="today"&&date!==today)return false;
      if(activeWasteFilter==="7days"&&(date<cutoff||date>today))return false;
      if(["expiry","storage","prep"].indexOf(activeWasteFilter)>=0&&wasteReasonGroup(r)!==activeWasteFilter)return false;
      var query=String($("wasteSearch").value||"").trim().toLowerCase();
      if(query){
        var haystack=[r.itemName,wasteReasonLabel(r.reason),r.notes,r.responsible,date].join(" ").toLowerCase();
        if(haystack.indexOf(query)<0)return false;
      }
      return true;
    });
    var key=activeWasteSort.key,direction=activeWasteSort.direction==="asc"?1:-1;
    filtered.sort(function(a,b){
      var av,bv;
      if(key==="createdAt"){av=Date.parse(a.createdAt||0)||0;bv=Date.parse(b.createdAt||0)||0;}
      else if(key==="qty"||key==="unitCost"||key==="cost"){av=key==="cost"?wasteCost(a):Number(a[key]||0);bv=key==="cost"?wasteCost(b):Number(b[key]||0);}
      else if(key==="reason"){av=wasteReasonLabel(a.reason);bv=wasteReasonLabel(b.reason);}
      else if(key==="responsible"){av=a.responsible||"مدير النظام";bv=b.responsible||"مدير النظام";}
      else{av=a.itemName||"";bv=b.itemName||"";}
      if(typeof av==="number"&&typeof bv==="number")return (av-bv)*direction;
      return String(av).localeCompare(String(bv),"ar")*direction;
    });
    $("wasteResultsCount").textContent=filtered.length+" سجل";
    $("wasteEmpty").classList.toggle("hidden",filtered.length>0);
    $("wasteTableBody").innerHTML=filtered.map(function(r){
      var note=wasteReasonLabel(r.reason)+(r.notes?" — "+r.notes:"");
      return '<tr><td>'+dateText(r.createdAt||Date.now())+' '+timeText(r.createdAt||Date.now())+'</td><td><b>'+escapeHtml(r.itemName||"خامة")+'</b></td><td>'+Number(r.qty||0).toFixed(3)+'</td><td>'+money(r.unitCost)+' ج.م</td><td><strong>'+money(wasteCost(r))+' ج.م</strong></td><td>'+escapeHtml(note)+'</td><td>'+escapeHtml(r.responsible||"مدير النظام")+'</td></tr>';
    }).join("");
    $("wasteFilters").querySelectorAll("[data-waste-filter]").forEach(function(button){
      button.classList.toggle("active",button.getAttribute("data-waste-filter")===activeWasteFilter);
    });
    $("wasteTableHead").querySelectorAll("[data-waste-sort]").forEach(function(button){
      var selected=button.getAttribute("data-waste-sort")===activeWasteSort.key;
      button.classList.toggle("active",selected);
      button.setAttribute("aria-sort",selected?(activeWasteSort.direction==="asc"?"ascending":"descending"):"none");
    });
  }
  function renderRecipes(){
    var old=$("recipeProduct").value;
    $("recipeProduct").innerHTML='<option value="">اختر الصنف</option>'+state.products.filter(function(p){return p.active!==false;}).map(function(p){return '<option value="'+escapeHtml(p.id)+'">'+escapeHtml(p.name)+'</option>';}).join("");
    $("recipeProduct").value=old;
    $("recipesTableBody").innerHTML=state.recipes.map(function(r){
      var p=state.products.find(function(x){return x.id===r.productId;});
      var parts=r.lines.map(function(l){var x=inv(l.inventoryId);return (x?escapeHtml(x.name):"خامة غير موجودة")+" × "+l.qty;}).join("، ");
      return '<tr><td>'+escapeHtml(p?p.name:"صنف محذوف")+'</td><td>'+parts+'</td><td>'+money(recipeCost(r))+' ج</td><td><button class="mini-btn" data-edit-recipe="'+escapeHtml(r.productId)+'">تعديل</button> <button class="mini-btn danger" data-delete-recipe="'+escapeHtml(r.productId)+'">حذف</button></td></tr>';
    }).join("");
  }
  function addRecipeRow(component){
    var row=document.createElement("div");row.className="recipe-line";
    row.innerHTML='<select class="recipe-inventory" required><option value="">اختر خامة</option>'+state.inventory.map(function(x){return '<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+' ('+escapeHtml(x.unit)+')</option>';}).join("")+'</select><input class="recipe-qty" type="number" min=".001" step=".001" required placeholder="الكمية"><button class="mini-btn danger" type="button" data-remove-line>حذف</button>';
    $("recipeLines").appendChild(row);
    if(component){row.querySelector(".recipe-inventory").value=component.inventoryId;row.querySelector(".recipe-qty").value=component.qty;}
  }
  function editRecipe(productId){
    var recipe=recipeFor(productId);
    $("recipeProduct").value=productId;
    $("recipeLines").innerHTML="";
    if(recipe&&recipe.lines.length){recipe.lines.forEach(function(line){addRecipeRow(line);});}
    else addRecipeRow();
    $("recipeForm").scrollIntoView({behavior:"smooth",block:"center"});
    showToast(recipe?"تم تحميل الوصفة للتعديل.":"الصنف ليس له وصفة بعد.");
  }
  function renderSuppliers(){
    var opts='<option value="">اختر المورد</option>'+state.suppliers.map(function(s){return '<option value="'+escapeHtml(s.id)+'">'+escapeHtml(s.name)+'</option>';}).join("");
    ["purchaseSupplier","treasurySupplier"].forEach(function(id){var e=$(id),old=e.value;e.innerHTML=opts;e.value=old;});
    $("suppliersTableBody").innerHTML=state.suppliers.map(function(s){return '<tr><td>'+escapeHtml(s.name)+'</td><td>'+escapeHtml(s.phone||"")+'</td><td><b>'+money(s.balance)+' ج</b></td><td><button class="mini-btn" data-edit-supplier="'+escapeHtml(s.id)+'">تعديل</button></td></tr>';}).join("");
  }
  function addPurchaseRow(){
    var row=document.createElement("div");row.className="purchase-line";
    row.innerHTML='<select class="purchase-inventory" required><option value="">اختر خامة</option>'+state.inventory.map(function(x){return '<option value="'+escapeHtml(x.id)+'">'+escapeHtml(x.name)+'</option>';}).join("")+'</select><input class="purchase-qty" type="number" min=".001" step=".001" required placeholder="الكمية"><input class="purchase-cost" type="number" min="0" step=".01" required placeholder="سعر الوحدة"><input class="purchase-expiry" type="date" title="تاريخ الصلاحية (اختياري)"><button class="mini-btn danger" type="button" data-remove-line>×</button>';
    $("purchaseLines").appendChild(row);updatePurchaseTotal();
  }
  function updatePurchaseTotal(){
    var total=Array.from(document.querySelectorAll(".purchase-line")).reduce(function(s,r){return s+(Number(r.querySelector(".purchase-qty").value)||0)*(Number(r.querySelector(".purchase-cost").value)||0);},0);
    $("purchaseTotal").textContent="الإجمالي: "+money(total)+" ج";return total;
  }
  function savePurchase(event){
    event.preventDefault();
    var supplier=state.suppliers.find(function(s){return s.id===$("purchaseSupplier").value;});
    var lines=Array.from(document.querySelectorAll(".purchase-line")).map(function(r){return {inventoryId:r.querySelector(".purchase-inventory").value,qty:Number(r.querySelector(".purchase-qty").value),unitCost:Number(r.querySelector(".purchase-cost").value),expiryDate:r.querySelector(".purchase-expiry").value||null};}).filter(function(l){return l.inventoryId&&l.qty>0&&l.unitCost>=0;});
    if(!supplier||!lines.length){showToast("اختر موردًا وخامة واحدة على الأقل.",true);return;}
    var total=lines.reduce(function(s,l){return s+l.qty*l.unitCost;},0),cash=$("purchasePayment").value==="cash";
    if(cash&&!shiftOpen()){showToast("افتح وردية قبل تسجيل شراء نقدي.",true);return;}
    var purchase={id:uid("pur"),invoiceNo:$("purchaseInvoiceNo").value.trim()||("PUR-"+(state.purchases.length+1)),supplierId:supplier.id,supplierName:supplier.name,total:total,paymentType:cash?"cash":"credit",createdAt:new Date().toISOString(),dayKey:dayKey(),lines:lines,notes:$("purchaseNotes").value.trim()};
    lines.forEach(function(l){
      var x=inv(l.inventoryId),oldVal=Number(x.stock)*Number(x.unitCost),newQty=Number(x.stock)+l.qty;
      x.unitCost=newQty?(oldVal+l.qty*l.unitCost)/newQty:l.unitCost;
      stockMove(x.id,"receipt",l.qty,purchase.invoiceNo,"استلام فاتورة من "+supplier.name,l.unitCost);state.stockBatches.push({id:uid("batch"),inventoryId:x.id,purchaseId:purchase.id,supplierId:supplier.id,supplierName:supplier.name,qtyReceived:l.qty,remainingQty:l.qty,unitCost:l.unitCost,expiryDate:l.expiryDate||null,receivedAt:purchase.createdAt});
    });
    if(cash)cashMovement("purchase_payment",total,"شراء خامات "+purchase.invoiceNo,{supplierId:supplier.id});
    else supplier.balance=Number(supplier.balance||0)+total;
    state.purchases.unshift(purchase);saveState();$("purchaseForm").reset();$("purchaseLines").innerHTML="";addPurchaseRow();renderPurchases();renderInventory();renderShifts();renderReports();
    showToast("تم تسجيل الشراء وإضافة الرصيد للمخزون دون اعتباره مصروفًا تشغيليًا.");
  }
  function renderPurchases(){
    renderSuppliers();
    $("purchasesTableBody").innerHTML=state.purchases.slice(0,100).map(function(p){return '<tr><td>'+dateText(p.createdAt)+'</td><td>'+escapeHtml(p.invoiceNo)+'</td><td>'+escapeHtml(p.supplierName)+'</td><td>'+money(p.total)+' ج</td><td>'+(p.paymentType==="credit"?"آجل":"نقدي")+'</td><td>'+p.lines.map(function(l,i){var x=inv(l.inventoryId);return '<div>'+escapeHtml(x?x.name:"خامة")+' × '+l.qty+(l.expiryDate?' · صلاحية '+escapeHtml(l.expiryDate):'')+' <button class="mini-btn" data-return-purchase="'+escapeHtml(p.id)+'" data-return-line="'+i+'">مرتجع</button></div>';}).join("")+'</td></tr>';}).join("");
  }
  function returnPurchaseLine(purchaseId,lineIndex){
    var p=state.purchases.find(function(x){return x.id===purchaseId;}),line=p&&p.lines[lineIndex],x=line&&inv(line.inventoryId);if(!p||!line||!x)return;
    var available=Number(line.qty)-Number(line.returnedQty||0),batchAvailable=state.stockBatches.filter(function(b){return b.purchaseId===p.id&&b.inventoryId===x.id;}).reduce(function(sum,b){return sum+Number(b.remainingQty||0);},0);if(state.stockBatches.some(function(b){return b.purchaseId===p.id&&b.inventoryId===x.id;}))available=Math.min(available,batchAvailable);var qty=Number(prompt("كمية المرتجع من "+x.name+"؟ المتاح للإرجاع "+available+" "+x.unit,available));
    if(!Number.isFinite(qty)||qty<=0||qty>available||qty>x.stock)return;
    if(p.paymentType==="cash"&&!shiftOpen()){showToast("افتح وردية لتسجيل المبلغ المسترد نقدًا.",true);return;}
    var amount=qty*Number(line.unitCost);stockMove(x.id,"purchase_return",-qty,p.invoiceNo,"مرتجع للمورد "+p.supplierName,line.unitCost);
    var batches=state.stockBatches.filter(function(b){return b.purchaseId===p.id&&b.inventoryId===x.id&&b.remainingQty>0;});var left=qty;batches.forEach(function(b){var take=Math.min(left,Number(b.remainingQty));b.remainingQty-=take;left-=take;});
    line.returnedQty=Number(line.returnedQty||0)+qty;
    if(p.paymentType==="credit"){var supplier=state.suppliers.find(function(s){return s.id===p.supplierId;});if(supplier)supplier.balance=Math.max(0,Number(supplier.balance||0)-amount);}
    else cashMovement("supplier_refund",amount,"مبلغ مرتجع مشتريات "+p.invoiceNo,{supplierId:p.supplierId});
    saveState();renderPurchases();renderInventory();renderShifts();renderReports();showToast("تم تسجيل مرتجع المورد وتحديث المخزون والحساب.");
  }
  function renderShifts(){
    var shift=shiftOpen(),expected=shiftExpected(shift);
    $("shiftStatus").textContent=shift?"وردية مفتوحة — "+(shift.cashier||"الكاشير"):"لا توجد وردية مفتوحة";
    $("shiftStatus").className="status-pill "+(shift?"status-ready":"status-cancelled");
    var rows=[["رصيد البداية",shift?money(shift.openingCash)+" ج":"—"],["المبيعات النقدية",shift?money(state.treasuryMovements.filter(function(m){return m.shiftId===shift.id&&m.type==="sale_cash";}).reduce(function(s,m){return s+m.amount;},0))+" ج":"—"],["المبيعات الإلكترونية",shift?money(state.orders.filter(function(o){return o.shiftId===shift.id&&o.paymentMethod!=="cash"&&o.status!=="cancelled";}).reduce(function(s,o){return s+o.total;},0))+" ج":"—"],["النقدية المتوقعة",money(expected)+" ج"]];
    $("shiftSummary").innerHTML=rows.map(function(x){return '<div class="report-card"><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>';}).join("");
    $("openShiftForm").classList.toggle("hidden",!!shift);$("closeShiftForm").classList.toggle("hidden",!shift);$("treasuryForm").classList.toggle("hidden",!shift);
    $("shiftReconcile").textContent=shift?"النقدية المتوقعة بالدرج: "+money(expected)+" جنيه":"";
    $("treasuryTableBody").innerHTML=state.treasuryMovements.slice(0,100).map(function(m){return '<tr><td>'+dateText(m.createdAt)+'</td><td>'+treasuryLabel(m.type)+(m.category?' · '+escapeHtml(m.category):"")+'</td><td>'+escapeHtml(m.description)+(m.responsible?' · المسؤول: '+escapeHtml(m.responsible):"")+'</td><td>'+(m.signedAmount>0?"+":"−")+money(m.amount)+' ج</td><td>'+escapeHtml((state.shifts.find(function(s){return s.id===m.shiftId;})||{}).cashier||"—")+'</td></tr>';}).join("");
    $("shiftsTableBody").innerHTML=state.shifts.map(function(s){return '<tr><td>'+escapeHtml(s.cashier||"")+'</td><td>'+dateText(s.openedAt)+'</td><td>'+(s.closedAt?dateText(s.closedAt):"—")+'</td><td>'+money(s.openingCash)+'</td><td>'+money(s.expectedCash||shiftExpected(s))+'</td><td>'+(s.actualCash==null?"—":money(s.actualCash))+'</td><td>'+(s.difference==null?"—":money(s.difference))+'</td><td>'+(s.closedAt?"مغلقة":"مفتوحة")+'</td></tr>';}).join("");
  }
  function renderCustomers(){
    var q=($("customerSearch").value||"").toLowerCase().trim();
    var list=state.customers.filter(function(c){return !q||(c.name+" "+c.phone).toLowerCase().indexOf(q)>=0;});
    $("customersCount").textContent=list.length+" عميل";
    $("customersTableBody").innerHTML=list.map(function(c){
      var orders=state.orders.filter(function(o){return o.customerId===c.id;});
      var total=orders.filter(function(o){return o.status!=="cancelled";}).reduce(function(s,o){return s+Number(o.total);},0);
      return '<tr><td>'+escapeHtml(c.name)+'</td><td>'+escapeHtml(c.phone)+'</td><td>'+(c.addresses||[]).length+'</td><td>'+orders.length+'</td><td>'+money(total)+' ج</td><td><button class="mini-btn" data-customer-detail="'+escapeHtml(c.id)+'">فواتير</button><button class="mini-btn" data-customer-edit="'+escapeHtml(c.id)+'">تعديل</button></td></tr>';
    }).join("");
  }
  function customerDetail(id){
    var c=state.customers.find(function(x){return x.id===id;});if(!c)return;
    var orders=state.orders.filter(function(o){return o.customerId===id;});
    $("customerInvoices").innerHTML='<p><b>'+escapeHtml(c.name)+'</b> — '+escapeHtml(c.phone)+'</p><p>العناوين: '+escapeHtml((c.addresses||[]).join(" / ")||"لا يوجد")+'</p><div class="table-scroll"><table><thead><tr><th>الفاتورة</th><th>التاريخ</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>'+orders.map(function(o){return '<tr><td>#'+o.orderNo+'</td><td>'+dateText(o.createdAt)+'</td><td>'+money(o.total)+' ج</td><td>'+statusLabel(o.status)+'</td></tr>';}).join("")+'</tbody></table></div>';
  }
  function editCustomerRecord(id){
    var c=state.customers.find(function(x){return x.id===id;});if(!c)return;
    $("customerId").value=c.id;$("customerEditName").value=c.name;$("customerEditPhone").value=c.phone;
    $("customerEditAddress").value="";$("customerFormTitle").textContent="تعديل بيانات العميل";
    $("customerForm").scrollIntoView({behavior:"smooth",block:"center"});
  }
  function returnOrder(id){
    var o=state.orders.find(function(x){return x.id===id;});if(!o||o.status!=="delivered"){showToast("المرتجع متاح للطلبات المسلّمة فقط.",true);return;}
    var already=Number(o.returnedRatio||0),remaining=1-already;if(remaining<=0){showToast("تم رد هذا الطلب بالكامل.",true);return;}
    if(o.paymentMethod==="cash"&&!shiftOpen()){showToast("افتح وردية قبل رد مبلغ نقدي.",true);switchView("shifts");return;}
    var pct=Number(prompt("اكتب نسبة المرتجع من الكمية الأصلية (من 1 إلى "+Math.round(remaining*100)+"%). مثال: 25",String(Math.round(remaining*100))));
    if(!Number.isFinite(pct)||pct<=0||pct>remaining*100)return;
    var ratio=pct/100,amount=Number(o.total)*ratio,cogs=Number(o.cogs||0)*ratio;
    restoreSale(o,"sales_return","مرتجع جزئي/كلي للطلب "+o.orderNo,ratio);o.returnedRatio=already+ratio;
    var ret={id:uid("ret"),orderId:o.id,orderNo:o.orderNo,amount:Math.max(0,(Number(o.subtotal)-Number(o.discount))*ratio),refundTotal:amount,cogsReturned:cogs,ratio:ratio,dayKey:dayKey(),createdAt:new Date().toISOString()};
    state.salesReturns.unshift(ret);if(o.returnedRatio>=.999999){o.status="returned";o.returnedRatio=1;}
    if(o.paymentMethod==="cash")cashMovement("sale_refund",amount,"رد "+pct+"% من فاتورة رقم "+o.orderNo);
    saveState();renderOrders();renderKitchen();renderInventory();renderShifts();renderReports();showToast("تم تسجيل المرتجع بنسبة "+pct+"% وإعادة حصة الخامات.");
  }
  function cancelNewOrder(id){
    var o=state.orders.find(function(x){return x.id===id;});if(!o||o.status!=="new"){showToast("الإلغاء متاح للطلب الجديد فقط.",true);return;}
    if(o.paymentMethod==="cash"&&!shiftOpen()){showToast("افتح وردية قبل عكس تحصيل الطلب النقدي.",true);switchView("shifts");return;}
    if(!confirm("إلغاء الطلب الجديد رقم "+o.orderNo+"؟"))return;
    restoreSale(o,"cancel_return","عكس خصم مخزون لطلب ملغي "+o.orderNo);
    if(o.paymentMethod==="cash")cashMovement("sale_cancel",o.total,"عكس تحصيل طلب ملغي "+o.orderNo);
    o.status="cancelled";saveState();renderOrders();renderKitchen();renderInventory();renderShifts();renderReports();showToast("تم الإلغاء وإرجاع الخامات.");
  }
  function exportStockMovementsCsv(){
    var rows=[["التاريخ","الخامة","نوع الحركة","الكمية","الرصيد بعد الحركة","تكلفة الوحدة","المرجع","ملاحظات"]];
    state.stockMovements.forEach(function(m){rows.push([dateText(m.createdAt)+" "+timeText(m.createdAt),m.itemName,stockLabel(m.type),m.qtyDelta,m.balanceAfter,m.unitCost,m.reference,m.notes]);});
    var csv="\\uFEFF"+rows.map(function(row){return row.map(function(v){return '"'+String(v==null?"":v).replace(/"/g,'""')+'"';}).join(",");}).join("\\r\\n");
    downloadFile("grill-smart-stock-movements-"+dayKey()+".csv",csv,"text/csv;charset=utf-8");
  }
  function renderCustomersAndFinance(){}
  function addAdditionalListeners(){
    $("inventoryForm").addEventListener("submit",function(e){
      e.preventDefault();var id=$("inventoryId").value,n=$("inventoryName").value.trim(),unit=$("inventoryUnit").value;
      var qty=Number($("inventoryStock").value),min=Number($("inventoryMin").value),cost=Number($("inventoryCost").value);
      if(qty<0||min<0||cost<0){showToast("القيم لا يمكن أن تكون سالبة.",true);return;}
      var x=inv(id);
      if(x){var delta=qty-x.stock;x.name=n;x.unit=unit;x.minStock=min;x.unitCost=cost;if(Math.abs(delta)>.000001)stockMove(x.id,delta>0?"adjustment_in":"adjustment_out",delta,"EDIT","تعديل رصيد",cost);}
      else{x={id:uid("inv"),name:n,unit:unit,stock:0,minStock:min,unitCost:cost};state.inventory.push(x);if(qty>0)stockMove(x.id,"opening",qty,"OPENING","رصيد افتتاحي",cost);}
      saveState();$("inventoryForm").reset();$("inventoryId").value="";$("inventoryFormTitle").textContent="إضافة خامة";renderInventory();renderReports();showToast("تم حفظ الخامة.");
    });
    $("stockMovementForm").addEventListener("submit",function(e){
      e.preventDefault();var x=inv($("movementInventory").value),type=$("movementType").value,qty=Number($("movementQty").value),delta=qty;
      if(!x||!Number.isFinite(qty)||qty<=0){showToast("اختر خامة وكمية صحيحة.",true);return;}
      if(type==="stocktake")delta=qty-x.stock;else if(["production_issue","waste","purchase_return","adjustment_out"].indexOf(type)>=0)delta=-qty;
      if(x.stock+delta<-.000001){showToast("الرصيد غير كافٍ.",true);return;}
      stockMove(x.id,type,delta,"MANUAL",$("movementNotes").value,x.unitCost);if(type==="waste")state.wasteRecords.unshift({id:uid("waste"),inventoryId:x.id,itemName:x.name,qty:qty,unitCost:Number(x.unitCost),cost:qty*Number(x.unitCost),reason:$("movementNotes").value.trim()||"غير محدد",responsible:$("movementResponsible").value.trim(),createdAt:new Date().toISOString(),dayKey:dayKey()});saveState();$("stockMovementForm").reset();renderInventory();renderReports();showToast("تم تسجيل حركة المخزون.");
    });
    $("wasteForm").addEventListener("submit",function(e){
      e.preventDefault();
      var item=inv($("wasteInventory").value),qty=Number($("wasteQty").value),reason=$("wasteReason").value,note=$("wasteNotes").value.trim();
      if(!item||!Number.isFinite(qty)||qty<=0){showToast("اختر خامة وأدخل كمية صحيحة.",true);return;}
      if(qty>Number(item.stock)+0.000001){showToast("الرصيد غير كافٍ لهذه الكمية.",true);return;}
      var reasonText=wasteReasonLabel(reason),shift=shiftOpen(),responsible=shift&&shift.cashier?shift.cashier:"مدير النظام";
      var recordId=uid("waste"),unitCost=Number(item.unitCost)||0,createdAt=new Date().toISOString(),stockBefore=Number(item.stock);
      var record={id:recordId,inventoryId:item.id,itemName:item.name,qty:qty,unitCost:unitCost,cost:qty*unitCost,reason:reason,notes:note,responsible:responsible,createdAt:createdAt,dayKey:dayKey()};
      try{
        stockMove(item.id,"waste_out",-qty,recordId,reasonText+(note?" — "+note:""),unitCost);
        state.wasteRecords.unshift(record);
        if(!saveState()){
          item.stock=stockBefore;
          state.stockMovements=state.stockMovements.filter(function(m){return m.reference!==recordId;});
          state.wasteRecords=state.wasteRecords.filter(function(w){return w.id!==recordId;});
          renderInventory();renderWaste();return;
        }
        $("wasteForm").reset();renderInventory();renderWaste();renderReports();
        showToast("تم تسجيل الخسارة وخصم "+qty.toFixed(3)+" من رصيد "+item.name+".");
      }catch(err){showToast(err.message||"تعذر تسجيل التالف.",true);}
    });
    $("wasteInventory").addEventListener("change",updateWasteEstimate);
    $("wasteQty").addEventListener("input",updateWasteEstimate);
    $("wasteSearch").addEventListener("input",renderWaste);
    $("wasteFilters").addEventListener("click",function(event){
      var button=event.target.closest("[data-waste-filter]");if(!button)return;
      activeWasteFilter=button.getAttribute("data-waste-filter");renderWaste();
    });
    $("wasteTableHead").addEventListener("click",function(event){
      var button=event.target.closest("[data-waste-sort]");if(!button)return;
      var key=button.getAttribute("data-waste-sort");
      if(activeWasteSort.key===key)activeWasteSort.direction=activeWasteSort.direction==="asc"?"desc":"asc";
      else{activeWasteSort.key=key;activeWasteSort.direction=key==="createdAt"?"desc":"asc";}
      renderWaste();
    });
    $("recipeForm").addEventListener("submit",function(e){
      e.preventDefault();var productId=$("recipeProduct").value;
      var lines=Array.from(document.querySelectorAll(".recipe-line")).map(function(r){return {inventoryId:r.querySelector(".recipe-inventory").value,qty:Number(r.querySelector(".recipe-qty").value)};}).filter(function(l){return l.inventoryId&&l.qty>0;});
      if(!productId||!lines.length){showToast("اختر الصنف ومكوناته.",true);return;}
      var map={};lines.forEach(function(l){map[l.inventoryId]=(map[l.inventoryId]||0)+l.qty;});
      var recipe=recipeFor(productId);if(!recipe){recipe={id:uid("rec"),productId:productId,lines:[]};state.recipes.push(recipe);}
      recipe.lines=Object.keys(map).map(function(id){return {inventoryId:id,qty:map[id]};});
      saveState();$("recipeLines").innerHTML="";recipe.lines.forEach(function(line){addRecipeRow(line);});renderInventory();showToast("تم حفظ الوصفة وتكلفتها "+money(recipeCost(recipe))+" ج.");
    });
    $("addRecipeLineBtn").addEventListener("click",function(){addRecipeRow();});
    $("recipeProduct").addEventListener("change",function(){var id=$("recipeProduct").value;if(!id){$("recipeLines").innerHTML="";addRecipeRow();return;}var recipe=recipeFor(id);$("recipeLines").innerHTML="";if(recipe&&recipe.lines.length)recipe.lines.forEach(function(line){addRecipeRow(line);});else addRecipeRow();});
    $("supplierForm").addEventListener("submit",function(e){
      e.preventDefault();var id=$("supplierId").value,s=state.suppliers.find(function(x){return x.id===id;});
      if(!s){s={id:uid("sup"),balance:0};state.suppliers.push(s);}
      s.name=$("supplierName").value.trim();s.phone=$("supplierPhone").value.trim();s.address=$("supplierAddress").value.trim();
      saveState();$("supplierForm").reset();$("supplierId").value="";renderPurchases();showToast("تم حفظ المورد.");
    });
    $("purchaseForm").addEventListener("submit",savePurchase);
    $("addPurchaseLineBtn").addEventListener("click",addPurchaseRow);
    $("purchaseLines").addEventListener("input",updatePurchaseTotal);
    $("treasuryType").addEventListener("change",function(){$("treasurySupplierLabel").classList.toggle("hidden",this.value!=="supplier_payment");});
    $("openShiftForm").addEventListener("submit",function(e){
      e.preventDefault();if(shiftOpen()){showToast("توجد وردية مفتوحة بالفعل.",true);return;}
      var opening=Number($("shiftOpeningCash").value);if(opening<0){showToast("رصيد بداية غير صحيح.",true);return;}
      state.shifts.unshift({id:uid("shift"),cashier:$("shiftCashier").value.trim()||"الكاشير",openingCash:opening,openedAt:new Date().toISOString(),closedAt:null});
      saveState();renderShifts();showToast("تم فتح الوردية.");
    });
    $("treasuryForm").addEventListener("submit",function(e){
      e.preventDefault();var type=$("treasuryType").value,amount=Number($("treasuryAmount").value),supplierId=$("treasurySupplier").value;
      try{
        if(type==="supplier_payment"){var s=state.suppliers.find(function(x){return x.id===supplierId;});if(!s||amount>s.balance){showToast("تحقق من المورد والرصيد المستحق.",true);return;}s.balance-=amount;}
        cashMovement(type,amount,$("treasuryDescription").value,{supplierId:supplierId,category:$("expenseCategory").value,responsible:$("expenseResponsible").value.trim()});saveState();$("treasuryForm").reset();$("treasurySupplierLabel").classList.add("hidden");renderShifts();renderReports();renderPurchases();showToast("تم تسجيل حركة الخزينة.");
      }catch(err){showToast(err.message,true);}
    });
    $("closeShiftForm").addEventListener("submit",function(e){
      e.preventDefault();var s=shiftOpen(),actual=Number($("shiftActualCash").value);if(!s||actual<0||!Number.isFinite(actual)){showToast("أدخل النقدية الفعلية بشكل صحيح.",true);return;}
      s.expectedCash=shiftExpected(s);s.actualCash=actual;s.difference=actual-s.expectedCash;s.closeNotes=$("shiftCloseNotes").value;s.closedAt=new Date().toISOString();saveState();renderShifts();renderReports();showToast("تم إقفال الوردية. الفرق: "+money(s.difference)+" جنيه.");
    });
    $("customerForm").addEventListener("submit",function(e){
      e.preventDefault();var id=$("customerId").value,name=$("customerEditName").value.trim(),phone=$("customerEditPhone").value.trim(),key=phoneKey(phone),addr=$("customerEditAddress").value.trim();
      if(!key){showToast("رقم الهاتف مطلوب.",true);return;}
      var duplicate=state.customers.find(function(c){return phoneKey(c.phone)===key&&c.id!==id;});if(duplicate){showToast("رقم الهاتف مسجل لعميل آخر.",true);return;}
      var c=state.customers.find(function(x){return x.id===id;});if(!c){c={id:uid("cus"),addresses:[],createdAt:new Date().toISOString()};state.customers.push(c);}
      c.name=name;c.phone=phone;c.addresses=Array.isArray(c.addresses)?c.addresses:[];
      if(addr&&c.addresses.indexOf(addr)<0)c.addresses.push(addr);
      saveState();$("customerForm").reset();$("customerId").value="";$("customerFormTitle").textContent="إضافة عميل";renderCustomers();customerDetail(c.id);showToast("تم حفظ العميل.");
    });
    $("customerSearch").addEventListener("input",renderCustomers);$("treasuryType").addEventListener("change",function(){$("expenseMeta").classList.toggle("hidden",this.value!=="expense");});
    $("testModeBtn").addEventListener("click",toggleTestMode);$("testDataSettingsBtn").addEventListener("click",toggleTestMode);$("clearTestDataBtn").addEventListener("click",clearTestData);
    $("exportAccountingCsvBtn").addEventListener("click",exportAccountingCsv);
    $("exportStockCsvBtn").addEventListener("click",exportStockMovementsCsv);
    $("customerPhone").addEventListener("blur",function(){var k=phoneKey(this.value),c=state.customers.find(function(x){return phoneKey(x.phone)===k;});if(c&&!$("customerName").value.trim())$("customerName").value=c.name;});
    $("recipeLines").innerHTML="";addRecipeRow();$("purchaseLines").innerHTML="";addPurchaseRow();updateTestModeUI();
  }
  function placeOrder() {
    if(!cart.length){showToast("أضف صنفًا واحدًا على الأقل.",true);return;}
    if(!shiftOpen()){showToast("يجب فتح وردية قبل تسجيل البيع.",true);switchView("shifts");return;}
    var name=$("customerName").value.trim(),phone=$("customerPhone").value.trim();
    if(activeOrderType==="delivery"&&!phone){showToast("أدخل رقم هاتف العميل لطلب التوصيل.",true);$("customerPhone").focus();return;}
    var plan;try{plan=saleStockPlan(cart);}catch(err){showToast(err.message,true);return;}
    var now=new Date();
    var order={id:"ord-"+now.getTime()+"-"+Math.random().toString(36).slice(2,7),orderNo:nextOrderNo(),dayKey:dayKey(now),createdAt:now.toISOString(),orderType:activeOrderType,customerName:name,customerPhone:phone,customerAddress:$("customerAddress")?$("customerAddress").value.trim():"",paymentMethod:$("paymentMethod").value,notes:$("orderNotes").value.trim(),items:cart.map(function(item){return Object.assign({},item);}),subtotal:subtotal(),discount:discountValue(),deliveryFee:deliveryFee(),total:totalValue(),status:"new",shiftId:shiftOpen().id,cogs:plan.cogs,stockLines:plan.stockLines,stockDeducted:plan.stockLines.length>0};
    consumeSale(order);ensureCustomer(order);state.orders.unshift(order);
    if(order.paymentMethod==="cash")cashMovement("sale_cash",order.total,"تحصيل طلب رقم "+order.orderNo,{reference:order.id});
    if(!saveState()){showToast("تعذر حفظ الطلب؛ لم يتم تأكيد العملية.",true);return;}
    currentReceiptId=order.id;renderDailyCount();renderReceipt(order);$("receiptModal").classList.remove("hidden");
    cart=[];$("discountInput").value="0";$("customerName").value="";$("customerPhone").value="";if($("customerAddress"))$("customerAddress").value="";$("orderNotes").value="";$("paymentMethod").value="cash";setOrderType("takeaway");renderCart();
    renderInventory();renderShifts();renderCustomers();showToast("تم حفظ الطلب رقم "+String(order.orderNo).padStart(3,"0"));
  }
  function renderDailyCount(){ $("todayOrdersCount").textContent=dailyOrders().length; }

  function renderOrders() {
    var status=$("orderStatusFilter").value,date=$("orderDateFilter").value;
    var filtered=state.orders.filter(function(o){return(status==="all"||o.status===status)&&(date==="all"||o.dayKey===dayKey());});
    $("ordersResultCount").textContent=filtered.length+" طلب";$("ordersEmpty").classList.toggle("hidden",filtered.length>0);
    $("ordersTableBody").innerHTML=filtered.map(function(o){
      var actions='<button class="mini-btn" data-view-receipt="'+escapeHtml(o.id)+'">فاتورة</button><button class="mini-btn whatsapp-mini-btn" data-whatsapp-receipt="'+escapeHtml(o.id)+'">إرسال الفاتورة واتساب</button>';
      if(o.status==="ready")actions+='<button class="mini-btn" data-whatsapp-order="'+escapeHtml(o.id)+'">إبلاغ جاهزية واتساب</button>';
      if(o.status==="new")actions+='<button class="mini-btn danger" data-cancel-order="'+escapeHtml(o.id)+'">إلغاء</button>';
      else if(o.status==="delivered")actions+='<button class="mini-btn danger" data-return-order="'+escapeHtml(o.id)+'">مرتجع</button>';
      else if(o.status==="preparing"||o.status==="ready")actions+='<button class="mini-btn" data-next-status="'+escapeHtml(o.id)+'">تحديث</button>';
      return '<tr><td><span class="order-number">#'+String(o.orderNo).padStart(3,"0")+'</span></td><td>'+timeText(o.createdAt)+'<br><small>'+dateText(o.createdAt)+'</small></td><td>'+escapeHtml(o.customerName||"عميل نقدي")+'</td><td>'+orderTypeLabel(o.orderType)+'</td><td><strong>'+money(o.total)+' ج</strong></td><td>'+paymentLabel(o.paymentMethod)+'</td><td>'+statusBadge(o.status)+'</td><td><div class="row-actions">'+actions+'</div></td></tr>';
    }).join("");
  }
  function nextStatus(order){return ({new:"preparing",preparing:"ready",ready:"delivered"})[order.status]||order.status;}
  function updateOrderStatus(id) {
    var order=state.orders.find(function(o){return o.id===id;}); if(!order)return;
    order.status=nextStatus(order); saveState(); renderOrders(); renderKitchen(); renderReports(); showToast("تم تحديث حالة الطلب إلى: "+statusLabel(order.status));
  }
  function cancelOrder(id){cancelNewOrder(id);}
  function renderKitchen() {
    var columns=[{status:"new",title:"طلبات جديدة",button:"بدء التجهيز"},{status:"preparing",title:"قيد التجهيز",button:"تم التجهيز"},{status:"ready",title:"جاهزة للتسليم",button:"تم التسليم"}];
    $("kitchenBoard").innerHTML=columns.map(function(col){
      var list=state.orders.filter(function(o){return o.status===col.status;});
      var cards=list.map(function(o){
        var lines=o.items.map(function(i){return '<li><strong>'+i.qty+' ×</strong> '+escapeHtml(i.name)+'</li>';}).join("");
        return '<article class="kitchen-order"><div class="kitchen-order-head"><strong>دور #'+String(o.orderNo).padStart(3,"0")+'</strong><time>'+timeText(o.createdAt)+'</time></div><span class="kitchen-order-type">'+orderTypeLabel(o.orderType)+(o.customerName?" · "+escapeHtml(o.customerName):"")+'</span><ul>'+lines+'</ul>'+(o.notes?'<p class="kitchen-note">'+escapeHtml(o.notes)+'</p>':'')+(o.status==="ready"?'<button class="btn btn-whatsapp" data-whatsapp-order="'+escapeHtml(o.id)+'">إبلاغ العميل واتساب</button>':'')+'<button class="btn btn-primary" data-kitchen-next="'+escapeHtml(o.id)+'">'+col.button+'</button></article>';
      }).join("");
      return '<div class="kitchen-column"><h3>'+col.title+'<span>'+list.length+'</span></h3>'+(cards||'<div class="kitchen-empty">لا توجد طلبات هنا حاليًا</div>')+'</div>';
    }).join("");
  }
  function productCostStatus(productId){
    var recipe=recipeFor(productId);
    if(!recipe||!recipe.lines||!recipe.lines.length)return {known:false,cost:0,reason:"لا توجد وصفة"};
    var missing=recipe.lines.filter(function(line){var item=inv(line.inventoryId);return !item||!(Number(item.unitCost)>0);});
    return {known:missing.length===0,cost:recipeCost(recipe),reason:missing.length?"أدخل تكلفة شراء الخامات":"مكتملة"};
  }
  function renderPrep(){
    var active=state.orders.filter(function(o){return ["new","preparing","ready"].indexOf(o.status)>=0;}).sort(function(a,b){return new Date(a.createdAt)-new Date(b.createdAt);});
    var totalItems=active.reduce(function(sum,o){return sum+o.items.reduce(function(n,i){return n+Number(i.qty||0);},0);},0);
    $("prepSummary").innerHTML='<div class="report-card"><span>طلبات تحت التحضير</span><strong>'+active.length+'</strong></div><div class="report-card"><span>إجمالي الوجبات</span><strong>'+totalItems+'</strong></div><div class="report-card"><span>خامات مرتبطة بوصفات</span><strong>'+state.recipes.length+'</strong></div>';
    $("prepOrders").innerHTML=active.length?active.map(function(order){
      var itemRows=order.items.map(function(line){
        var recipe=recipeFor(line.id),product=state.products.find(function(p){return p.id===line.id;}),status=productCostStatus(line.id);
        var components=recipe&&recipe.lines.length?recipe.lines.map(function(part){var ingredient=inv(part.inventoryId);return '<li><span>'+escapeHtml(ingredient?ingredient.name:"خامة غير موجودة")+'</span><b>'+money(Number(part.qty)*Number(line.qty))+' '+escapeHtml(ingredient?ingredient.unit:"")+'</b></li>';}).join(""):'<li>لا توجد وصفة مسجلة</li>';
        var unitPrice=Number(line.unitPrice||0),unitCost=status.cost,profit=unitPrice-unitCost;
        return '<div class="prep-item"><div class="prep-item-head"><strong>'+escapeHtml(line.name)+'</strong><span>الكمية: '+Number(line.qty)+'</span></div><ul class="prep-ingredients">'+components+'</ul><div class="prep-finance"><span>تكلفة الوحدة <b>'+(status.known?money(unitCost)+" ج":"غير مكتملة")+'</b></span><span>سعر البيع <b>'+money(unitPrice)+' ج</b></span><span>الربح المتوقع <b>'+(status.known?money(profit)+" ج":"—")+'</b></span></div></div>';
      }).join("");
      var orderCostKnown=order.items.every(function(line){return productCostStatus(line.id).known;});
      var orderCost=order.items.reduce(function(sum,line){return sum+productCostStatus(line.id).cost*Number(line.qty);},0);
      var nextLabel=order.status==="new"?"بدء التحضير":order.status==="preparing"?"تحديد كجاهز":"تسليم الطلب";
      return '<article class="prep-order-card"><div class="prep-order-head"><div><strong>دور #'+String(order.orderNo).padStart(3,"0")+'</strong><span>'+escapeHtml(order.customerName||"عميل نقدي")+' · '+timeText(order.createdAt)+'</span></div>'+statusBadge(order.status)+'</div><div class="prep-order-items">'+itemRows+'</div><div class="prep-order-total"><span>إجمالي البيع <b>'+money(order.total)+' ج</b></span><span>تكلفة الخامات <b>'+(orderCostKnown?money(orderCost)+" ج":"غير مكتملة")+'</b></span><button class="btn btn-primary btn-small" data-prep-next="'+escapeHtml(order.id)+'">'+nextLabel+'</button></div>'+(order.notes?'<p class="kitchen-note">ملاحظات: '+escapeHtml(order.notes)+'</p>':'')+'</article>';
    }).join(""):'<div class="kitchen-empty">لا توجد طلبات تحتاج إلى تحضير حاليًا.</div>';
    $("prepPricingBody").innerHTML=state.products.filter(function(p){return p.active!==false;}).map(function(p){
      var c=productCostStatus(p.id),price=Number(p.price||0),profit=price-c.cost,margin=price>0?profit/price*100:0;
      return '<tr><td><b>'+escapeHtml(p.name)+'</b></td><td>'+(c.known?money(c.cost)+" ج":"—")+'</td><td>'+money(price)+' ج</td><td>'+(c.known?money(profit)+" ج":"—")+'</td><td>'+(c.known?money(margin)+"%":"—")+'</td><td>'+(c.known?'<span class="status-pill status-ready">مكتملة</span>':'<span class="status-pill status-cancelled">غير مكتملة — '+escapeHtml(c.reason)+'</span>')+'</td></tr>';
    }).join("");
  }
  function renderMenu() {
    var activeCount=state.products.filter(function(p){return p.active!==false;}).length;
    var offersCount=state.products.filter(function(p){return p.active!==false&&p.offerPrice!=null&&Number(p.offerPrice)>0&&Number(p.offerPrice)<Number(p.price);}).length;
    $("menuSummary").innerHTML='<div><strong>'+state.products.length+'</strong> إجمالي الأصناف</div><div><strong>'+activeCount+'</strong> صنف متاح</div><div><strong>'+offersCount+'</strong> عرض نشط</div>';
    $("menuEmpty").classList.toggle("hidden",state.products.length>0);
    $("menuTableBody").innerHTML=state.products.map(function(p){
      var offer=p.offerPrice!=null&&Number(p.offerPrice)>0?money(p.offerPrice)+" ج":"—";
      return '<tr><td><strong>'+escapeHtml(p.name)+'</strong></td><td>'+escapeHtml(p.category)+'</td><td>'+money(p.price)+' ج</td><td>'+offer+'</td><td>'+(p.active!==false?'<span class="status-pill status-ready">متاح</span>':'<span class="status-pill status-cancelled">متوقف</span>')+'</td><td><div class="row-actions"><button class="mini-btn" data-edit-product="'+escapeHtml(p.id)+'">تعديل</button><button class="mini-btn danger" data-toggle-product="'+escapeHtml(p.id)+'">'+(p.active!==false?"إيقاف":"تفعيل")+'</button></div></td></tr>';
    }).join("");
  }
  function renderReports() {
    var today=dailyOrders(),sales=today.filter(function(o){return o.status!=="cancelled";});
    var gross=sales.reduce(function(sum,o){return sum+Number(o.subtotal||0);},0);
    var discounts=sales.reduce(function(sum,o){return sum+Number(o.discount||0);},0);
    var returns=state.salesReturns.filter(function(r){return r.dayKey===dayKey();});
    var returnValue=returns.reduce(function(sum,r){return sum+Number(r.amount||0);},0);
    var netSales=gross-discounts-returnValue;
    var cogs=sales.reduce(function(sum,o){return sum+Number(o.cogs||0);},0)-returns.reduce(function(sum,r){return sum+Number(r.cogsReturned||0);},0);
    
    var grossProfit=netSales-cogs;
    var expenses=state.treasuryMovements.filter(function(m){return m.dayKey===dayKey()&&m.type==="expense";}).reduce(function(sum,m){return sum+Number(m.amount||0);},0);
    var wasteCost=state.wasteRecords.filter(function(w){return w.dayKey===dayKey();}).reduce(function(s,w){return s+Number(w.cost||0);},0);var netProfit=grossProfit-expenses-wasteCost;
    var delivery=sales.filter(function(o){return o.status!=="returned";}).reduce(function(sum,o){return sum+Number(o.deliveryFee||0);},0);
    var cancelled=today.filter(function(o){return o.status==="cancelled";}).length;
    var returned=returns.length;
    var inventoryValue=state.inventory.reduce(function(sum,i){return sum+Number(i.stock||0)*Number(i.unitCost||0);},0);
    var liveSales=sales.filter(function(o){return o.status!=="returned";});
    var avg=liveSales.length?liveSales.reduce(function(sum,o){return sum+Number(o.total||0);},0)/liveSales.length:0;
    $("reportDate").textContent=new Date().toLocaleDateString("ar-EG",{weekday:"long",year:"numeric",month:"long",day:"numeric"});
    $("reportCards").innerHTML=[["إجمالي المبيعات",money(gross)+" ج","قبل الخصومات والمرتجعات"],["صافي المبيعات",money(netSales)+" ج","بعد الخصم والمرتجع"],["مجمل الربح",money(grossProfit)+" ج","صافي المبيعات − COGS"],["صافي الربح",money(netProfit)+" ج","بعد المصروفات التشغيلية"],["عدد الطلبات",liveSales.length,"غير ملغي وغير مرتجع"],["متوسط الفاتورة",money(avg)+" ج","متوسط قيمة الطلب"],["قيمة المخزون",money(inventoryValue)+" ج","الرصيد × تكلفة الوحدة"],["رسوم التوصيل",money(delivery)+" ج","تُعرض منفصلة عن صافي المبيعات"]].map(function(x){return '<div class="report-card"><span>'+x[0]+'</span><strong>'+x[1]+'</strong><small>'+x[2]+'</small></div>';}).join("");
    $("accountingStatement").innerHTML='<h3>قائمة الدخل اليومية</h3><div class="statement-row"><span>إجمالي المبيعات</span><strong>'+money(gross)+' ج</strong></div><div class="statement-row negative"><span>− الخصومات</span><strong>'+money(discounts)+' ج</strong></div><div class="statement-row negative"><span>− المرتجعات</span><strong>'+money(returnValue)+' ج</strong></div><div class="statement-row statement-total"><span>= صافي المبيعات</span><strong>'+money(netSales)+' ج</strong></div><div class="statement-row negative"><span>− تكلفة البضاعة المباعة (COGS)</span><strong>'+money(cogs)+' ج</strong></div><div class="statement-row statement-total"><span>= مجمل الربح</span><strong>'+money(grossProfit)+' ج</strong></div><div class="statement-row negative"><span>− المصروفات التشغيلية</span><strong>'+money(expenses)+' ج</strong></div><div class="statement-row negative"><span>− الهالك والتالف</span><strong>'+money(wasteCost)+' ج</strong></div><div class="statement-row statement-final"><span>= صافي الربح</span><strong>'+money(netProfit)+' ج</strong></div>';
    $("reportExtra").innerHTML='<div class="report-extra-card"><strong>الطلبات الملغاة</strong><span>'+cancelled+'</span></div><div class="report-extra-card"><strong>الطلبات المرتجعة</strong><span>'+returned+'</span></div><div class="report-extra-card"><strong>إيراد إضافي</strong><span>'+money(state.treasuryMovements.filter(function(m){return m.dayKey===dayKey()&&m.type==="additional_income";}).reduce(function(sum,m){return sum+m.amount;},0))+' ج</span></div><div class="report-extra-card"><strong>مشتريات اليوم (مخزون)</strong><span>'+money(state.purchases.filter(function(p){return p.dayKey===dayKey();}).reduce(function(sum,p){return sum+p.total;},0))+' ج</span><small>لا تُحتسب كمصروف تشغيلي</small></div><div class="report-extra-card"><strong>تكلفة الهالك والتالف</strong><span>'+money(wasteCost)+' ج</span></div>';
    $("recentOrdersBody").innerHTML=today.slice(0,7).map(function(o){return '<tr><td>#'+String(o.orderNo).padStart(3,"0")+'</td><td>'+timeText(o.createdAt)+'</td><td>'+money(o.total)+' ج</td><td>'+statusBadge(o.status)+'</td></tr>';}).join("")||'<tr><td colspan="4" class="catalog-empty">لا توجد مبيعات اليوم</td></tr>';
    $("paymentBreakdown").innerHTML=["cash","card","wallet","other"].map(function(method){var value=liveSales.filter(function(o){return o.paymentMethod===method;}).reduce(function(sum,o){return sum+Number(o.total);},0);return '<div class="payment-line"><span>'+paymentLabel(method)+'</span><strong>'+money(value)+' ج</strong></div>';}).join("");
  }
  function exportAccountingCsv(){
    var sales=dailyOrders().filter(function(o){return o.status!=="cancelled";});
    var gross=sales.reduce(function(sum,o){return sum+Number(o.subtotal||0);},0);
    var discounts=sales.reduce(function(sum,o){return sum+Number(o.discount||0);},0);
    var returns=state.salesReturns.filter(function(r){return r.dayKey===dayKey();});
    var returned=returns.reduce(function(sum,r){return sum+Number(r.amount||0);},0);
    var cogs=sales.reduce(function(sum,o){return sum+Number(o.cogs||0);},0)-returns.reduce(function(sum,r){return sum+Number(r.cogsReturned||0);},0);
    var expenses=state.treasuryMovements.filter(function(m){return m.dayKey===dayKey()&&m.type==="expense";}).reduce(function(sum,m){return sum+Number(m.amount||0);},0);var wasteCost=state.wasteRecords.filter(function(w){return w.dayKey===dayKey();}).reduce(function(sum,w){return sum+Number(w.cost||0);},0);
    var rows=[["البند","القيمة"],["إجمالي المبيعات",gross],["الخصومات",discounts],["المرتجعات",returned],["صافي المبيعات",gross-discounts-returned],["تكلفة البضاعة المباعة",cogs],["مجمل الربح",gross-discounts-returned-cogs],["المصروفات التشغيلية",expenses],["الهالك والتالف",wasteCost],["صافي الربح",gross-discounts-returned-cogs-expenses-wasteCost]];
    var csv="\uFEFF"+rows.map(function(row){return row.map(function(v){return '"'+String(v==null?"":v).replace(/"/g,'""')+'"';}).join(",");}).join("\r\n");
    downloadFile("grill-smart-accounting-"+dayKey()+".csv",csv,"text/csv;charset=utf-8");
  }
  function renderSettings() {
    $("settingRestaurantName").value=state.settings.restaurantName||""; $("settingRestaurantPhone").value=state.settings.restaurantPhone||"";
    $("settingReceiptFooter").value=state.settings.receiptFooter||""; $("settingDeliveryFee").value=Number(state.settings.deliveryFee)||0;
    $("settingCardSize").value=state.settings.cardSize||"comfortable";
  }

  function renderReceipt(order) {
    var name=escapeHtml(state.settings.restaurantName||"مشويات سمارت");
    var rows=order.items.map(function(i){return '<tr><td>'+escapeHtml(i.name)+'</td><td>'+i.qty+'</td><td>'+money(i.unitPrice*i.qty)+'</td></tr>';}).join("");
    $("receiptContent").innerHTML='<div class="receipt-head"><h3>'+name+'</h3>'+(state.settings.restaurantPhone?'<p>'+escapeHtml(state.settings.restaurantPhone)+'</p>':'')+'<p>فاتورة بيع</p></div><div class="receipt-meta"><span>رقم الدور: <strong>#'+String(order.orderNo).padStart(3,"0")+'</strong></span><span>'+dateText(order.createdAt)+' '+timeText(order.createdAt)+'</span></div><div class="receipt-meta"><span>العميل: '+escapeHtml(order.customerName||"عميل نقدي")+'</span><span>'+orderTypeLabel(order.orderType)+'</span></div><table class="receipt-items"><thead><tr><th>الصنف</th><th>كمية</th><th>قيمة</th></tr></thead><tbody>'+rows+'</tbody></table><div class="receipt-total"><div><span>الإجمالي الفرعي</span><strong>'+money(order.subtotal)+'</strong></div><div><span>الخصم</span><strong>'+money(order.discount)+'</strong></div>'+(order.deliveryFee?'<div><span>التوصيل</span><strong>'+money(order.deliveryFee)+'</strong></div>':'')+'<div class="grand"><span>الإجمالي</span><strong>'+money(order.total)+' جنيه</strong></div><div><span>طريقة الدفع</span><strong>'+paymentLabel(order.paymentMethod)+'</strong></div></div><div class="receipt-footer">'+escapeHtml(state.settings.receiptFooter||"شكرًا لزيارتكم")+'</div>';
  }
  function openReceipt(id) {
    var order=state.orders.find(function(o){return o.id===id;}); if(!order)return;
    currentReceiptId=id; renderReceipt(order); $("receiptModal").classList.remove("hidden");
  }
  function whatsappPhone(value) {
    var phone=String(value||"").replace(/\D/g,"");
    if(phone.indexOf("0020")===0)phone=phone.slice(2);
    if(phone.indexOf("01")===0&&phone.length===11)phone="20"+phone.slice(1);
    else if(phone.indexOf("1")===0&&phone.length===10)phone="20"+phone;
    return phone.length>=10&&phone.length<=15?phone:"";
  }
  function openWhatsApp(order,message) {
    if(!order)return;
    var phone=whatsappPhone(order.customerPhone);
    var url="https://web.whatsapp.com/send?"+(phone?"phone="+encodeURIComponent(phone)+"&":"")+"text="+encodeURIComponent(message);
    // Use a real anchor click inside the user's click gesture; window.open with noopener can return null even when it opens.
    var link=document.createElement("a");
    link.href=url;link.target="_blank";link.rel="noopener noreferrer";
    document.body.appendChild(link);link.click();link.remove();
    if(!phone)showToast("واتساب اتفتح برسالة جاهزة؛ اختار محادثة العميل لإرسالها.");
  }
  function receiptMessage(order) {
    var lines=["فاتورة "+(state.settings.restaurantName||"مشويات سمارت"),"رقم الدور: "+String(order.orderNo).padStart(3,"0"),"التاريخ: "+dateText(order.createdAt)+" "+timeText(order.createdAt),"--------------------"];
    order.items.forEach(function(i){lines.push(i.qty+" × "+i.name+" = "+money(i.qty*i.unitPrice)+" جنيه");});
    lines.push("--------------------"); lines.push("الإجمالي: "+money(order.total)+" جنيه"); lines.push("شكرًا لزيارتكم"); return lines.join("\n");
  }
  function readyMessage(order) {
    return ["أهلاً "+(order.customerName||"بك")+" 🌟","طلبك من "+(state.settings.restaurantName||"مشويات سمارت")+" أصبح جاهزًا للاستلام.","رقم الدور: "+String(order.orderNo).padStart(3,"0"),"الإجمالي: "+money(order.total)+" جنيه","نتشرف بخدمتك ❤️"].join("\n");
  }
  function shareReceipt() {
    var order=state.orders.find(function(o){return o.id===currentReceiptId;}); if(!order)return;
    openWhatsApp(order,receiptMessage(order));
  }

  function openProductModal(product) {
    $("productForm").reset(); $("productId").value=product?product.id:""; $("productModalTitle").textContent=product?"تعديل الصنف":"إضافة صنف جديد";
    $("productName").value=product?product.name:""; $("productCategory").value=product?product.category:"مشويات";
    $("productUnit").value=product?product.unit:"وجبة"; $("productPrice").value=product?product.price:"";
    $("productOfferPrice").value=product&&product.offerPrice!=null?product.offerPrice:""; $("productActive").checked=product?product.active!==false:true;
    $("productModal").classList.remove("hidden");
  }
  function saveProduct(event) {
    event.preventDefault(); var id=$("productId").value,price=Number($("productPrice").value),offerRaw=$("productOfferPrice").value.trim(),offer=offerRaw===""?null:Number(offerRaw);
    if(!Number.isFinite(price)||price<=0){showToast("أدخل سعرًا صحيحًا أكبر من صفر.",true);return;}
    if(offer!==null&&(!Number.isFinite(offer)||offer<=0||offer>=price)){showToast("سعر العرض يجب أن يكون أكبر من صفر وأقل من السعر الأساسي.",true);return;}
    var item={id:id||("p-"+Date.now()+"-"+Math.random().toString(36).slice(2,5)),name:$("productName").value.trim(),category:$("productCategory").value.trim(),unit:$("productUnit").value.trim()||"وحدة",price:price,offerPrice:offer,active:$("productActive").checked,emoji:"🍢"};
    var index=state.products.findIndex(function(p){return p.id===id;});
    if(index>=0){item.emoji=state.products[index].emoji||"🍢";state.products[index]=item;}else state.products.push(item);
    saveState(); $("productModal").classList.add("hidden"); renderMenu(); renderCategories(); renderOfferStrip(); renderProducts(); showToast("تم حفظ بيانات الصنف.");
  }
  function toggleProduct(id) {
    var item=state.products.find(function(p){return p.id===id;}); if(!item)return;
    item.active=item.active===false; saveState(); renderMenu(); renderCategories(); renderProducts(); renderOfferStrip();
    showToast(item.active?"تم تفعيل الصنف.":"تم إيقاف الصنف.");
  }

  function downloadFile(name,content,type) {
    var blob=new Blob([content],{type:type}),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},1000);
  }
  function backupData() {
    var data={app:"Grill Smart Web",version:2,mode:isTestMode?"test":"live",createdAt:new Date().toISOString(),state:state};
    downloadFile("grill-smart-backup-"+dayKey()+".json",JSON.stringify(data,null,2),"application/json;charset=utf-8");
    showToast("تم تجهيز النسخة الاحتياطية.");
  }
  function restoreData(file) {
    var reader=new FileReader();
    reader.onload=function(){
      try{
        var parsed=JSON.parse(String(reader.result||"")),recovered=parsed.state||parsed;
        if(parsed.mode&&parsed.mode!==(isTestMode?"test":"live"))throw new Error("backup mode mismatch");if(!parsed.mode&&isTestMode)throw new Error("legacy backups can only be restored to live data");
        if(!recovered||(recovered.version!==1&&recovered.version!==2)||!Array.isArray(recovered.products)||!Array.isArray(recovered.orders)||!recovered.settings)throw new Error("invalid");
        var defaults=freshState();["products","orders","inventory","stockMovements","recipes","suppliers","purchases","treasuryMovements","shifts","customers","salesReturns","stockBatches","wasteRecords"].forEach(function(k){if(!Array.isArray(recovered[k]))recovered[k]=defaults[k];});
        recovered.settings=Object.assign(defaults.settings,recovered.settings||{});recovered.version=2;
        if(!window.confirm("سيتم استبدال بيانات هذا المتصفح بالنسخة المختارة. هل تريد المتابعة؟"))return;
        state=recovered; if(!saveState())return; cart=[]; renderAll(); showToast("تم استرجاع النسخة الاحتياطية الشاملة بنجاح.");
      }catch(err){showToast("الملف غير صالح أو لا يخص مشويات سمارت.",true);}
      finally{$("restoreFile").value="";}
    };
    reader.onerror=function(){showToast("تعذر قراءة الملف.",true);}; reader.readAsText(file);
  }
  function exportCsv() {
    var rows=[["رقم الطلب","التاريخ","الوقت","العميل","نوع الطلب","الأصناف","الإجمالي","الخصم","التوصيل","الدفع","الحالة"]];
    state.orders.forEach(function(o){rows.push([o.orderNo,dateText(o.createdAt),timeText(o.createdAt),o.customerName||"عميل نقدي",orderTypeLabel(o.orderType),o.items.map(function(i){return i.qty+" × "+i.name;}).join(" / "),o.total,o.discount,o.deliveryFee,paymentLabel(o.paymentMethod),statusLabel(o.status)]);});
    var csv="\uFEFF"+rows.map(function(row){return row.map(function(v){return '"'+String(v==null?"":v).replace(/"/g,'""')+'"';}).join(",");}).join("\r\n");
    downloadFile("grill-smart-orders-"+dayKey()+".csv",csv,"text/csv;charset=utf-8");
  }
  function clearCart() {
    if(!cart.length)return; if(!window.confirm("هل تريد إلغاء الطلب الحالي ومسح الأصناف المختارة؟"))return;
    cart=[];$("discountInput").value="0";renderCart();
  }
  function resetData() {
    if(!window.confirm("تنبيه: سيتم حذف كل الطلبات والأصناف والإعدادات المحفوظة في هذا المتصفح. هل أنت متأكد؟"))return;
    state=freshState();cart=[];saveState();renderAll();showToast("تمت إعادة بيانات البداية.");
  }
  function saveSettings(event) {
    event.preventDefault();
    state.settings.restaurantName=$("settingRestaurantName").value.trim()||"مشويات سمارت";
    state.settings.restaurantPhone=$("settingRestaurantPhone").value.trim(); state.settings.receiptFooter=$("settingReceiptFooter").value.trim();
    state.settings.deliveryFee=Math.max(0,Number($("settingDeliveryFee").value)||0); state.settings.cardSize=$("settingCardSize").value;
    saveState();applyCardSize();renderCart();showToast("تم حفظ الإعدادات.");
  }
  function renderAll() {
    renderCategories();renderOfferStrip();renderProducts();renderCart();renderDailyCount();renderOrders();renderKitchen();renderPrep();renderMenu();renderReports();renderSettings();renderInventory();renderWaste();renderPurchases();renderShifts();renderCustomers();
    $("firstRunNotice").classList.toggle("hidden",!!state.dismissedFirstRun); $("footerYear").textContent=new Date().getFullYear();
  }
  function updateClock(){ $("liveClock").textContent=new Date().toLocaleTimeString("ar-EG",{hour:"2-digit",minute:"2-digit"}); }

  document.addEventListener("click",function(event){
    var view=event.target.closest("[data-view]"); if(view){switchView(view.getAttribute("data-view"));return;}
    var go=event.target.closest("[data-go-view]"); if(go){switchView(go.getAttribute("data-go-view"));return;}
    var category=event.target.closest("[data-category]"); if(category){activeCategory=category.getAttribute("data-category");renderCategories();renderProducts();return;}
    var add=event.target.closest("[data-add-product]"); if(add){addToCart(add.getAttribute("data-add-product"));return;}
    var qty=event.target.closest("[data-qty]"); if(qty){var ix=Number(qty.getAttribute("data-index"));if(cart[ix]){cart[ix].qty+=Number(qty.getAttribute("data-qty"));if(cart[ix].qty<=0)cart.splice(ix,1);renderCart();}return;}
    var remove=event.target.closest("[data-remove]"); if(remove){cart.splice(Number(remove.getAttribute("data-remove")),1);renderCart();return;}
    var type=event.target.closest("[data-order-type]"); if(type){setOrderType(type.getAttribute("data-order-type"));return;}
    var next=event.target.closest("[data-next-status]"); if(next){updateOrderStatus(next.getAttribute("data-next-status"));return;}
    var kitchen=event.target.closest("[data-kitchen-next]"); if(kitchen){updateOrderStatus(kitchen.getAttribute("data-kitchen-next"));return;}
    var prepNext=event.target.closest("[data-prep-next]"); if(prepNext){updateOrderStatus(prepNext.getAttribute("data-prep-next"));renderPrep();return;}
    var whatsappReceipt=event.target.closest("[data-whatsapp-receipt]"); if(whatsappReceipt){var invoiceOrder=state.orders.find(function(o){return o.id===whatsappReceipt.getAttribute("data-whatsapp-receipt");});if(invoiceOrder)openWhatsApp(invoiceOrder,receiptMessage(invoiceOrder));return;}
    var whatsapp=event.target.closest("[data-whatsapp-order]"); if(whatsapp){var order=state.orders.find(function(o){return o.id===whatsapp.getAttribute("data-whatsapp-order");});if(order)openWhatsApp(order,readyMessage(order));return;}
    var cancel=event.target.closest("[data-cancel-order]"); if(cancel){cancelOrder(cancel.getAttribute("data-cancel-order"));return;}
    var returned=event.target.closest("[data-return-order]"); if(returned){returnOrder(returned.getAttribute("data-return-order"));return;}
    var editInv=event.target.closest("[data-edit-inventory]"); if(editInv){var x=inv(editInv.getAttribute("data-edit-inventory"));if(x){$("inventoryId").value=x.id;$("inventoryName").value=x.name;$("inventoryUnit").value=x.unit;$("inventoryStock").value=x.stock;$("inventoryMin").value=x.minStock;$("inventoryCost").value=x.unitCost;$("inventoryFormTitle").textContent="تعديل خامة";}return;}
    var editRecipeButton=event.target.closest("[data-edit-recipe]"); if(editRecipeButton){editRecipe(editRecipeButton.getAttribute("data-edit-recipe"));return;}
    var delRecipe=event.target.closest("[data-delete-recipe]"); if(delRecipe){state.recipes=state.recipes.filter(function(x){return x.productId!==delRecipe.getAttribute("data-delete-recipe");});saveState();renderInventory();return;}
    var removeLine=event.target.closest("[data-remove-line]"); if(removeLine){removeLine.closest(".recipe-line,.purchase-line").remove();updatePurchaseTotal();return;}
    var editSupplier=event.target.closest("[data-edit-supplier]"); if(editSupplier){var supplier=state.suppliers.find(function(x){return x.id===editSupplier.getAttribute("data-edit-supplier");});if(supplier){$("supplierId").value=supplier.id;$("supplierName").value=supplier.name;$("supplierPhone").value=supplier.phone||"";$("supplierAddress").value=supplier.address||"";}return;}
    var purchaseReturn=event.target.closest("[data-return-purchase]");if(purchaseReturn){returnPurchaseLine(purchaseReturn.getAttribute("data-return-purchase"),Number(purchaseReturn.getAttribute("data-return-line")));return;}var detailCustomer=event.target.closest("[data-customer-detail]"); if(detailCustomer){customerDetail(detailCustomer.getAttribute("data-customer-detail"));return;}
    var editCustomer=event.target.closest("[data-customer-edit]"); if(editCustomer){editCustomerRecord(editCustomer.getAttribute("data-customer-edit"));return;}
    var receipt=event.target.closest("[data-view-receipt]"); if(receipt){openReceipt(receipt.getAttribute("data-view-receipt"));return;}
    var edit=event.target.closest("[data-edit-product]"); if(edit){openProductModal(state.products.find(function(p){return p.id===edit.getAttribute("data-edit-product");}));return;}
    var toggle=event.target.closest("[data-toggle-product]"); if(toggle){toggleProduct(toggle.getAttribute("data-toggle-product"));return;}
    var close=event.target.closest("[data-close-modal]"); if(close){$(close.getAttribute("data-close-modal")).classList.add("hidden");return;}
  });

  addAdditionalListeners();
  $("productSearch").addEventListener("input",renderProducts);
  $("discountInput").addEventListener("input",renderCart);
  $("saveOrderBtn").addEventListener("click",placeOrder);
  $("clearCartBtn").addEventListener("click",clearCart);
  $("addProductBtn").addEventListener("click",function(){openProductModal(null);});
  $("productForm").addEventListener("submit",saveProduct);
  $("orderStatusFilter").addEventListener("change",renderOrders);
  $("orderDateFilter").addEventListener("change",renderOrders);
  $("settingsForm").addEventListener("submit",saveSettings);
  $("backupBtn").addEventListener("click",backupData);
  $("backupTopBtn").addEventListener("click",backupData);
  $("restoreBtn").addEventListener("click",function(){$("restoreFile").click();});
  $("restoreFile").addEventListener("change",function(event){if(event.target.files&&event.target.files[0])restoreData(event.target.files[0]);});
  $("resetDataBtn").addEventListener("click",resetData);
  $("exportCsvBtn").addEventListener("click",exportCsv);
  $("printReceiptBtn").addEventListener("click",function(){window.print();});
  $("receiptWhatsappBtn").addEventListener("click",shareReceipt);
  $("mobileMenuBtn").addEventListener("click",function(){$("sidebar").classList.toggle("open");});
  $("dismissNotice").addEventListener("click",function(){state.dismissedFirstRun=true;saveState();$("firstRunNotice").classList.add("hidden");});
  $("receiptModal").addEventListener("click",function(event){if(event.target===$("receiptModal"))$("receiptModal").classList.add("hidden");});
  $("productModal").addEventListener("click",function(event){if(event.target===$("productModal"))$("productModal").classList.add("hidden");});
  window.addEventListener("storage",function(event){if(event.key===activeStorageKey()&&event.newValue){state=loadState(activeStorageKey());renderAll();showToast("تم تحديث البيانات من تبويب آخر.");}});
  renderAll();updateClock();setInterval(updateClock,30000);
  if("serviceWorker" in navigator&&location.protocol.indexOf("http")===0){window.addEventListener("load",function(){navigator.serviceWorker.register("./sw.js?build=20261222-08",{scope:"./",updateViaCache:"none"}).then(function(registration){return registration.update();}).catch(function(err){console.warn("Offline cache is unavailable",err);});});}
})();