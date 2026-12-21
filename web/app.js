(function () {
  "use strict";
  var STORAGE_KEY = "grill_smart_web_v1";
  var TEST_STORAGE_KEY = "grill_smart_web_test_v1";
  var isTestMode = false;
  function activeStorageKey(){ return isTestMode ? TEST_STORAGE_KEY : STORAGE_KEY; }
  var activeCategory = "الكل";
  var activeOrderType = "takeaway";
  var cart = [];
  var currentReceiptId = null;
  var toastTimer = null;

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
      treasuryMovements: [], shifts: [], customers: [], salesReturns: [],
      settings: {restaurantName:"مشويات سمارت",restaurantPhone:"",receiptFooter:"شكرًا لزيارتكم… نورتونا",deliveryFee:0,cardSize:"comfortable"},
      dismissedFirstRun: false
    };
  }

  function loadState(key) {
    var targetKey=key||activeStorageKey();
    try {
      var raw=localStorage.getItem(targetKey); if(!raw)return freshState();
      var parsed=JSON.parse(raw);
      if(!parsed||!Array.isArray(parsed.products)||!Array.isArray(parsed.orders)||(parsed.version!==1&&parsed.version!==2))return freshState();
      var defaults=freshState(), oldVersion=parsed.version;
      ["products","orders","inventory","stockMovements","recipes","suppliers","purchases","treasuryMovements","shifts","customers","salesReturns"].forEach(function(k){if(!Array.isArray(parsed[k]))parsed[k]=defaults[k];});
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
  function statusClass(value) { return "status-"+(["new","preparing","ready","delivered","cancelled"].indexOf(value)>=0?value:"new"); }
  function statusBadge(value) { return '<span class="status-pill '+statusClass(value)+'">'+escapeHtml(statusLabel(value))+'</span>'; }
  function dailyOrders() { var today=dayKey(); return state.orders.filter(function(o){return o.dayKey===today;}); }
  function nextOrderNo() { return dailyOrders().reduce(function(max,o){return Math.max(max,Number(o.orderNo)||0);},0)+1; }
  function subtotal() { return cart.reduce(function(sum,item){return sum+item.unitPrice*item.qty;},0); }
  function discountValue() { var amount=$("discountInput")?Math.max(0,Number($("discountInput").value)||0):0; return Math.min(amount,subtotal()); }
  function deliveryFee() { return activeOrderType==="delivery"?Math.max(0,Number(state.settings.deliveryFee)||0):0; }
  function totalValue() { return Math.max(0,subtotal()-discountValue()+deliveryFee()); }

  function switchView(view) {
    var names={pos:"الكاشير",orders:"سجل الطلبات",kitchen:"شاشة المطبخ",menu:"الأصناف والعروض",reports:"التقارير",settings:"الإعدادات",inventory:"المخزون والوصفات",purchases:"الموردون والمشتريات",shifts:"الورديات والخزينة",customers:"العملاء"};
    document.querySelectorAll("[data-view-section]").forEach(function(el){el.classList.toggle("active",el.id==="view-"+view);});
    document.querySelectorAll(".nav-link").forEach(function(el){el.classList.toggle("active",el.getAttribute("data-view")===view);});
    $("pageTitle").textContent=names[view]||"مشويات سمارت"; $("sidebar").classList.remove("open");
    if(view==="orders")renderOrders(); if(view==="kitchen")renderKitchen(); if(view==="menu")renderMenu(); if(view==="reports")renderReports(); if(view==="settings")renderSettings();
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

  function placeOrder() {
    if(!cart.length){showToast("أضف صنفًا واحدًا على الأقل.",true);return;}
    var name=$("customerName").value.trim(),phone=$("customerPhone").value.trim();
    if(activeOrderType==="delivery"&&!phone){showToast("أدخل رقم هاتف العميل لطلب التوصيل.",true);$("customerPhone").focus();return;}
    var now=new Date();
    var order={id:"ord-"+now.getTime()+"-"+Math.random().toString(36).slice(2,7),orderNo:nextOrderNo(),dayKey:dayKey(now),createdAt:now.toISOString(),orderType:activeOrderType,customerName:name,customerPhone:phone,paymentMethod:$("paymentMethod").value,notes:$("orderNotes").value.trim(),items:cart.map(function(item){return Object.assign({},item);}),subtotal:subtotal(),discount:discountValue(),deliveryFee:deliveryFee(),total:totalValue(),status:"new"};
    state.orders.unshift(order);
    if(!saveState()){state.orders.shift();return;}
    currentReceiptId=order.id; renderDailyCount(); renderReceipt(order); $("receiptModal").classList.remove("hidden");
    cart=[]; $("discountInput").value="0"; $("customerName").value=""; $("customerPhone").value=""; $("orderNotes").value=""; $("paymentMethod").value="cash"; setOrderType("takeaway"); renderCart();
    showToast("تم حفظ الطلب رقم "+String(order.orderNo).padStart(3,"0"));
  }
  function renderDailyCount(){ $("todayOrdersCount").textContent=dailyOrders().length; }

  function renderOrders() {
    var status=$("orderStatusFilter").value,date=$("orderDateFilter").value;
    var filtered=state.orders.filter(function(o){return(status==="all"||o.status===status)&&(date==="all"||o.dayKey===dayKey());});
    $("ordersResultCount").textContent=filtered.length+" طلب"; $("ordersEmpty").classList.toggle("hidden",filtered.length>0);
    $("ordersTableBody").innerHTML=filtered.map(function(o){
      var actions='<button class="mini-btn" data-view-receipt="'+escapeHtml(o.id)+'">فاتورة</button>';
      if(o.status!=="delivered"&&o.status!=="cancelled")actions+='<button class="mini-btn" data-next-status="'+escapeHtml(o.id)+'">تحديث</button><button class="mini-btn danger" data-cancel-order="'+escapeHtml(o.id)+'">إلغاء</button>';
      return '<tr><td><span class="order-number">#'+String(o.orderNo).padStart(3,"0")+'</span></td><td>'+timeText(o.createdAt)+'<br><small>'+dateText(o.createdAt)+'</small></td><td>'+escapeHtml(o.customerName||"عميل نقدي")+'</td><td>'+orderTypeLabel(o.orderType)+'</td><td><strong>'+money(o.total)+' ج</strong></td><td>'+paymentLabel(o.paymentMethod)+'</td><td>'+statusBadge(o.status)+'</td><td><div class="row-actions">'+actions+'</div></td></tr>';
    }).join("");
  }
  function nextStatus(order){return ({new:"preparing",preparing:"ready",ready:"delivered"})[order.status]||order.status;}
  function updateOrderStatus(id) {
    var order=state.orders.find(function(o){return o.id===id;}); if(!order)return;
    order.status=nextStatus(order); saveState(); renderOrders(); renderKitchen(); renderReports(); showToast("تم تحديث حالة الطلب إلى: "+statusLabel(order.status));
  }
  function cancelOrder(id) {
    var order=state.orders.find(function(o){return o.id===id;}); if(!order)return;
    if(!window.confirm("هل تريد إلغاء الطلب رقم "+String(order.orderNo).padStart(3,"0")+"؟"))return;
    order.status="cancelled"; saveState(); renderOrders(); renderKitchen(); renderReports(); showToast("تم إلغاء الطلب.");
  }
  function renderKitchen() {
    var columns=[{status:"new",title:"طلبات جديدة",button:"بدء التجهيز"},{status:"preparing",title:"قيد التجهيز",button:"تم التجهيز"},{status:"ready",title:"جاهزة للتسليم",button:"تم التسليم"}];
    $("kitchenBoard").innerHTML=columns.map(function(col){
      var list=state.orders.filter(function(o){return o.status===col.status;});
      var cards=list.map(function(o){
        var lines=o.items.map(function(i){return '<li><strong>'+i.qty+' ×</strong> '+escapeHtml(i.name)+'</li>';}).join("");
        return '<article class="kitchen-order"><div class="kitchen-order-head"><strong>دور #'+String(o.orderNo).padStart(3,"0")+'</strong><time>'+timeText(o.createdAt)+'</time></div><span class="kitchen-order-type">'+orderTypeLabel(o.orderType)+(o.customerName?" · "+escapeHtml(o.customerName):"")+'</span><ul>'+lines+'</ul>'+(o.notes?'<p class="kitchen-note">'+escapeHtml(o.notes)+'</p>':'')+'<button class="btn btn-primary" data-kitchen-next="'+escapeHtml(o.id)+'">'+col.button+'</button></article>';
      }).join("");
      return '<div class="kitchen-column"><h3>'+col.title+'<span>'+list.length+'</span></h3>'+(cards||'<div class="kitchen-empty">لا توجد طلبات هنا حاليًا</div>')+'</div>';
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
    var today=dailyOrders(),completed=today.filter(function(o){return o.status!=="cancelled";}),cancelled=today.filter(function(o){return o.status==="cancelled";});
    var gross=completed.reduce(function(sum,o){return sum+Number(o.total);},0),count=completed.length,average=count?gross/count:0;
    $("reportDate").textContent=new Date().toLocaleDateString("ar-EG",{weekday:"long",year:"numeric",month:"long",day:"numeric"});
    $("reportCards").innerHTML=[["إجمالي المبيعات",money(gross)+" ج","بعد استبعاد الطلبات الملغاة"],["عدد الطلبات",count,"طلب غير ملغي"],["متوسط الطلب",money(average)+" ج","متوسط قيمة الطلب"],["الطلبات الملغاة",cancelled.length,"تظهر بشكل منفصل"]].map(function(i){return '<div class="report-card"><span>'+i[0]+'</span><strong>'+i[1]+'</strong><small>'+i[2]+'</small></div>';}).join("");
    $("recentOrdersBody").innerHTML=today.slice(0,7).map(function(o){return '<tr><td>#'+String(o.orderNo).padStart(3,"0")+'</td><td>'+timeText(o.createdAt)+'</td><td>'+money(o.total)+' ج</td><td>'+statusBadge(o.status)+'</td></tr>';}).join("")||'<tr><td colspan="4" class="catalog-empty">لا توجد مبيعات اليوم</td></tr>';
    $("paymentBreakdown").innerHTML=["cash","card","wallet","other"].map(function(method){var value=completed.filter(function(o){return o.paymentMethod===method;}).reduce(function(sum,o){return sum+Number(o.total);},0);return '<div class="payment-line"><span>'+paymentLabel(method)+'</span><strong>'+money(value)+' ج</strong></div>';}).join("");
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
  function receiptMessage(order) {
    var lines=["فاتورة "+(state.settings.restaurantName||"مشويات سمارت"),"رقم الدور: "+String(order.orderNo).padStart(3,"0"),"التاريخ: "+dateText(order.createdAt)+" "+timeText(order.createdAt),"--------------------"];
    order.items.forEach(function(i){lines.push(i.qty+" × "+i.name+" = "+money(i.qty*i.unitPrice)+" جنيه");});
    lines.push("--------------------"); lines.push("الإجمالي: "+money(order.total)+" جنيه"); lines.push("شكرًا لزيارتكم"); return lines.join("\n");
  }
  function shareReceipt() {
    var order=state.orders.find(function(o){return o.id===currentReceiptId;}); if(!order)return;
    var phone=(order.customerPhone||"").replace(/[^0-9]/g,""); if(phone.indexOf("01")===0)phone="2"+phone;
    var url="https://web.whatsapp.com/send"+(phone?"?phone="+encodeURIComponent(phone)+"&":"?")+"text="+encodeURIComponent(receiptMessage(order));
    window.open(url,"_blank","noopener,noreferrer");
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
    var data={app:"Grill Smart Web",version:1,createdAt:new Date().toISOString(),state:state};
    downloadFile("grill-smart-backup-"+dayKey()+".json",JSON.stringify(data,null,2),"application/json;charset=utf-8");
    showToast("تم تجهيز النسخة الاحتياطية.");
  }
  function restoreData(file) {
    var reader=new FileReader();
    reader.onload=function(){
      try{
        var parsed=JSON.parse(String(reader.result||"")),recovered=parsed.state||parsed;
        if(!recovered||recovered.version!==1||!Array.isArray(recovered.products)||!Array.isArray(recovered.orders)||!recovered.settings)throw new Error("invalid");
        if(!window.confirm("سيتم استبدال بيانات هذا المتصفح بالنسخة المختارة. هل تريد المتابعة؟"))return;
        state=recovered; if(!saveState())return; cart=[]; renderAll(); showToast("تم استرجاع النسخة الاحتياطية بنجاح.");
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
    renderCategories();renderOfferStrip();renderProducts();renderCart();renderDailyCount();renderOrders();renderKitchen();renderMenu();renderReports();renderSettings();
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
    var cancel=event.target.closest("[data-cancel-order]"); if(cancel){cancelOrder(cancel.getAttribute("data-cancel-order"));return;}
    var receipt=event.target.closest("[data-view-receipt]"); if(receipt){openReceipt(receipt.getAttribute("data-view-receipt"));return;}
    var edit=event.target.closest("[data-edit-product]"); if(edit){openProductModal(state.products.find(function(p){return p.id===edit.getAttribute("data-edit-product");}));return;}
    var toggle=event.target.closest("[data-toggle-product]"); if(toggle){toggleProduct(toggle.getAttribute("data-toggle-product"));return;}
    var close=event.target.closest("[data-close-modal]"); if(close){$(close.getAttribute("data-close-modal")).classList.add("hidden");return;}
  });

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
  window.addEventListener("storage",function(event){if(event.key===STORAGE_KEY&&event.newValue){state=loadState();renderAll();showToast("تم تحديث البيانات من تبويب آخر.");}});
  renderAll();updateClock();setInterval(updateClock,30000);
  if("serviceWorker" in navigator&&location.protocol.indexOf("http")===0){window.addEventListener("load",function(){navigator.serviceWorker.register("./sw.js").catch(function(err){console.warn("Offline cache is unavailable",err);});});}
})();