
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import { getFirestore, collection, addDoc, doc, getDoc, getDocs, onSnapshot, query, where, orderBy, updateDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

// إعدادات مشروع Firebase الخاص بدشلوط إكسبريس
const firebaseConfig = {
  apiKey: "AIzaSyDsHq3g7d1rSv-yqWCE_kfuVa32JcEZPsA",
  authDomain: "dashlout-express.firebaseapp.com",
  projectId: "dashlout-express",
  storageBucket: "dashlout-express.firebasestorage.app",
  messagingSenderId: "763949688741",
  appId: "1:763949688741:web:54a336f8de0d576cf12a4c"
};

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
let currentUser = null, isAdmin = false, isSignup = false, stopNotifications = null, firstNoticeSnapshot = true;

const adminRoute = new URLSearchParams(location.search).get('admin') === '1' || location.pathname.replace(/\/$/, '').endsWith('/admin');
const statuses = ['جديد','تسعير الطلب','بانتظار موافقة العميل','تم التأكيد','جاري التنفيذ','مكتمل','ملغي'];

function toast(msg){
  const t=$('toast');
  t.textContent=msg;
  t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'),3200);
}

function esc(s=''){
  return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function dateText(v){
  if(!v)return 'لم يحدد';
  try{return new Date(v).toLocaleString('ar-EG')}catch{return 'لم يحدد'}
}

async function createNotice(data){
  try { await addDoc(collection(db,'notifications'),{...data,read:false,createdAt:serverTimestamp()}); }
  catch(error){ console.error('Notification write failed:',error); }
}
function watchNotifications(user){
  if(stopNotifications) stopNotifications();
  firstNoticeSnapshot=true;
  const noticeQuery=isAdmin?query(collection(db,'notifications'),where('recipientRole','==','admin')):query(collection(db,'notifications'),where('recipientRole','==','customer'),where('recipientUid','==',user.uid));
  stopNotifications=onSnapshot(noticeQuery,snapshot=>{
    const items=snapshot.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
    $('notificationToggle').textContent='الإشعارات ('+items.filter(n=>!n.read).length+')';
    $('notificationList').innerHTML=items.length?items.slice(0,30).map(n=>'<article class="notice-item '+(n.read?'is-read':'')+'"><div><b>'+esc(n.title||'إشعار جديد')+'</b><p>'+esc(n.body||'')+'</p></div>'+(n.read?'':'<button class="text-btn" data-read="'+n.id+'">تمت القراءة</button>')+'</article>').join(''):'<div class="notice">مفيش إشعارات لحد دلوقتي.</div>';
    if(!firstNoticeSnapshot && 'Notification' in window && Notification.permission==='granted'){
      snapshot.docChanges().filter(c=>c.type==='added').forEach(c=>{const n=c.doc.data();new Notification(n.title||'دشلوط إكسبريس',{body:n.body||'عندك تحديث جديد'});});
    }
    firstNoticeSnapshot=false;
  },error=>{console.error('Notification listener:',error);$('notificationList').innerHTML='<div class="notice">تعذر تحميل الإشعارات. راجع قواعد Firestore.</div>';});
}
$('notificationToggle').addEventListener('click',()=> $('notifications').classList.toggle('hidden'));
$('enableNotifications').addEventListener('click',async()=>{
  if(!('Notification' in window)){toast('المتصفح لا يدعم التنبيهات.');return;}
  const permission=await Notification.requestPermission();
  toast(permission==='granted'?'تم تفعيل التنبيه أثناء فتح البرنامج.':'لم يتم السماح بالتنبيهات.');
});
$('notificationList').addEventListener('click',async event=>{
  const b=event.target.closest('[data-read]');if(!b)return;
  try{await updateDoc(doc(db,'notifications',b.dataset.read),{read:true});}catch(error){console.error(error);toast('تعذر تحديث الإشعار.');}
});
function openAuth(){
  $('authMessage').textContent='';
  $('authDialog').showModal();
}

$('authBtn').addEventListener('click',()=>currentUser?signOut(auth):openAuth());

$('toggleAuth').addEventListener('click',()=>{
  isSignup=!isSignup;
  $('authTitle').textContent=isSignup?'إنشاء حساب جديد':'تسجيل الدخول';
  $('authSubmit').textContent=isSignup?'إنشاء الحساب':'دخول';
  $('toggleAuth').textContent=isSignup?'عندي حساب بالفعل':'إنشاء حساب جديد';
  $('resetPassword').classList.toggle('hidden',isSignup);
  $('authMessage').textContent='';
});

$('authSubmit').addEventListener('click',async()=>{
  const email=$('email').value.trim(),password=$('password').value;
  if(!email||password.length<6){
    $('authMessage').textContent='اكتب بريد إلكتروني وكلمة مرور 6 أحرف على الأقل.';
    return;
  }
  try{
    if(isSignup)await createUserWithEmailAndPassword(auth,email,password);
    else await signInWithEmailAndPassword(auth,email,password);
    $('authDialog').close();
    toast(isSignup?'تم إنشاء الحساب بنجاح':'تم تسجيل الدخول');
  }catch(e){
    $('authMessage').textContent=authError(e.code);
  }
});

$('resetPassword').addEventListener('click',async()=>{
  const email=$('email').value.trim();
  if(!email){
    $('authMessage').textContent='اكتب البريد الإلكتروني الأول.';
    return;
  }
  try{
    await sendPasswordResetEmail(auth,email);
    $('authMessage').textContent='بعتنالك رابط تغيير كلمة المرور على بريدك.';
  }catch(e){
    $('authMessage').textContent=authError(e.code);
  }
});

function authError(code){
  return ({
    'auth/email-already-in-use':'البريد ده مسجل قبل كده.',
    'auth/invalid-email':'البريد الإلكتروني غير صحيح.',
    'auth/weak-password':'كلمة المرور ضعيفة.',
    'auth/invalid-credential':'البريد أو كلمة المرور غير صحيحة.',
    'auth/network-request-failed':'راجع اتصال الإنترنت وحاول تاني.'
  })[code]||'حصلت مشكلة. راجع البيانات وحاول تاني.';
}

onAuthStateChanged(auth,async user=>{
  currentUser=user;
  isAdmin=false;

  $('authBtn').textContent=user?'تسجيل الخروج':'دخول / حساب جديد';
  $('signedOut').classList.toggle('hidden',!!user);
  $('bookingForm').classList.toggle('hidden',!user||adminRoute);
  $('myOrders').classList.toggle('hidden',!user||adminRoute);
  $('adminPanel').classList.add('hidden');

  if(stopNotifications){stopNotifications();stopNotifications=null;}
  $('notificationToggle').classList.toggle('hidden',!user);
  $('notifications').classList.add('hidden');
  if(!user){
    if(adminRoute)openAuth();
    return;
  }

  try{
    const a=await getDoc(doc(db,'admins',user.uid));
    isAdmin=a.exists()&&a.data().active===true;
  }catch(e){
    console.error(e);
  }

  if(adminRoute){
    if(!isAdmin){
      $('hero').classList.add('hidden');
      $('services').classList.add('hidden');
      $('booking').classList.add('hidden');
      $('myOrders').classList.add('hidden');
      $('adminPanel').classList.remove('hidden');
      $('adminOrders').innerHTML='<div class="notice">الحساب ده مش عنده صلاحية الإدارة.</div>';
      return;
    }

    watchNotifications(user);
    $('hero').classList.add('hidden');
    $('services').classList.add('hidden');
    $('booking').classList.add('hidden');
    $('myOrders').classList.add('hidden');
    $('adminPanel').classList.remove('hidden');
    loadAdmin();
  }else{
    watchNotifications(user);
    $('hero').classList.remove('hidden');
    $('services').classList.remove('hidden');
    loadMine();
  }
});

$('bookingForm').addEventListener('submit',async e=>{
  e.preventDefault();
  if(!currentUser)return openAuth();

  const btn=e.submitter;
  btn.disabled=true;

  try{
    const bookingRef=await addDoc(collection(db,'bookings'),{
      ownerUid:currentUser.uid,
      email:currentUser.email||'',
      phone:$('phone').value.trim(),
      serviceType:$('serviceType').value,
      pickup:$('pickup').value.trim(),
      dropoff:$('dropoff').value.trim(),
      when:$('when').value,
      details:$('details').value.trim(),
      status:'جديد',
      quote:null,
      customerDecision:'pending',
      createdAt:serverTimestamp(),
      updatedAt:serverTimestamp()
    });

    await createNotice({recipientRole:'admin',ownerUid:currentUser.uid,bookingId:bookingRef.id,title:'طلب جديد',body:'وصل طلب خدمة جديد يحتاج المراجعة.'});
    e.target.reset();
    toast('طلبك وصل بنجاح، هنراجع السعر ونتواصل معاك.');
    loadMine();
  }catch(err){
    console.error(err);
    toast('ما قدرناش نبعت الطلب. راجع إعدادات قاعدة البيانات وحاول تاني.');
  }finally{
    btn.disabled=false;
  }
});

async function loadMine(){
  if(!currentUser)return;

  try{
    const q=query(
      collection(db,'bookings'),
      where('ownerUid','==',currentUser.uid)
    );

    const snap=await getDocs(q);

    $('ordersList').innerHTML=snap.empty
      ?'<div class="notice">لسه معندكش طلبات. أول ما تبعت طلب هيظهر هنا.</div>'
      :snap.docs.map(d=>{
        const x=d.data();

        return `<article class="order">
          <div class="order-top">
            <b>${esc(x.serviceType)}</b>
            <span class="status">${esc(x.status)}</span>
          </div>
          <p>من: ${esc(x.pickup)} ← إلى: ${esc(x.dropoff)}</p>
          <p>الموعد: ${esc(x.when||'غير محدد')} · رقم الطلب: ${esc(d.id.slice(0,8))}</p>
          <p>السعر: <b>${x.quote==null?'لسه بيتحدد':esc(x.quote)+' جنيه'}</b></p>
          ${x.status==='بانتظار موافقة العميل'&&x.customerDecision==='pending'?`
            <div class="order-actions">
              <button class="btn btn-primary" data-decision="approved" data-id="${d.id}">موافق على السعر</button>
              <button class="btn btn-outline" data-decision="rejected" data-id="${d.id}">مش موافق</button>
            </div>
          `:''}
        </article>`;
      }).join('');

  }catch(e){
    console.error(e);
    $('ordersList').innerHTML='<div class="notice">تعذر تحميل الطلبات. قد تحتاج قاعدة البيانات إلى فهرس للاستعلام.</div>';
  }
}

$('ordersList').addEventListener('click',async e=>{
  const b=e.target.closest('[data-decision]');
  if(!b)return;

  try{
await updateDoc(doc(db,'bookings',b.dataset.id),{
  customerDecision:b.dataset.decision,
  status:b.dataset.decision==='approved'?'تم التأكيد':'ملغي',
  updatedAt:serverTimestamp()
});
    await createNotice({recipientRole:'admin',ownerUid:currentUser.uid,bookingId:b.dataset.id,title:'رد عميل على السعر',body:b.dataset.decision==='approved'?'العميل وافق على السعر.':'العميل رفض السعر.'});    
          

    
    loadMine();
  }catch(err){
    toast('تعذر تسجيل الرد');
  }
});

function money(value){
  return Number(value||0).toLocaleString('ar-EG',{maximumFractionDigits:2})+' جنيه';
}

async function loadFinance(){
  if(!isAdmin||!currentUser)return;
  try{
    const [bookingSnap,expenseSnap]=await Promise.all([
      getDocs(collection(db,'bookings')),
      getDocs(collection(db,'expenses'))
    ]);
    const completed=bookingSnap.docs
      .map(d=>({id:d.id,...d.data()}))
      .filter(x=>x.status==='مكتمل'&&typeof x.finalPrice==='number');
    const expenses=expenseSnap.docs.map(d=>({id:d.id,...d.data()}))
      .sort((a,b)=>(b.expenseDate?.toMillis?.()||0)-(a.expenseDate?.toMillis?.()||0));
    const revenue=completed.reduce((sum,x)=>sum+x.finalPrice,0);
    const cost=expenses.reduce((sum,x)=>sum+Number(x.amount||0),0);
    $('financeRevenue').textContent=money(revenue);
    $('financeExpenses').textContent=money(cost);
    $('financeNet').textContent=money(revenue-cost);
    $('expenseList').innerHTML=expenses.length?expenses.slice(0,20).map(x=>
      '<article class="order"><div class="order-top"><b>'+esc(x.category||'مصروف')+'</b><b>'+money(x.amount)+'</b></div><p>'+esc(x.note||'بدون ملاحظات')+'</p><p>'+esc(x.expenseDate?.toDate?.().toLocaleDateString('ar-EG')||'تاريخ غير متاح')+'</p></article>'
    ).join(''):'<div class="notice">لا توجد مصروفات مسجلة.</div>';
    $('completedList').innerHTML=completed.length?completed.sort((a,b)=>(b.completedAt?.toMillis?.()||0)-(a.completedAt?.toMillis?.()||0)).slice(0,30).map(x=>
      '<article class="order"><div class="order-top"><b>'+esc(x.serviceType||'خدمة')+'</b><b>'+money(x.finalPrice)+'</b></div><p>'+esc(x.phone||'')+' · '+esc(x.pickup||'')+' ← '+esc(x.dropoff||'')+'</p><p>تاريخ الإكمال: '+esc(x.completedAt?.toDate?.().toLocaleString('ar-EG')||'غير مسجل')+'</p></article>'
    ).join(''):'<div class="notice">لا توجد خدمات مكتملة حتى الآن.</div>';
  }catch(error){
    console.error('Finance loading failed:',error);
    toast('تعذر تحميل الحسابات. راجع صلاحيات Firestore.');
  }
}

$('refreshFinance').addEventListener('click',loadFinance);
$('expenseForm').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!isAdmin||!currentUser)return;
  const amount=Number($('expenseAmount').value);
  const dateValue=$('expenseDate').value;
  if(!Number.isFinite(amount)||amount<=0||!dateValue){
    toast('اكتب مبلغًا موجبًا وتاريخًا صحيحًا.');
    return;
  }
  const button=event.submitter;
  button.disabled=true;
  try{
    await addDoc(collection(db,'expenses'),{
      amount,
      category:$('expenseCategory').value,
      note:$('expenseNote').value.trim(),
      expenseDate:new Date(dateValue+'T12:00:00'),
      createdAt:serverTimestamp(),
      createdBy:currentUser.uid
    });
    event.target.reset();
    toast('تم تسجيل المصروف.');
    await loadFinance();
  }catch(error){
    console.error('Expense save failed:',error);
    toast('تعذر تسجيل المصروف. راجع قواعد Firestore.');
  }finally{button.disabled=false;}
});

function loadAdmin(){
  loadFinance();
  const q=query(
    collection(db,'bookings'),
    orderBy('createdAt','desc')
  );

  onSnapshot(q,snap=>{
    $('adminOrders').innerHTML=snap.empty
      ?'<div class="notice">مفيش طلبات لحد دلوقتي.</div>'
      :snap.docs.map(d=>{
        const x=d.data();

        return `<article class="order">
          <div class="order-top">
            <b>${esc(x.serviceType)} · ${esc(x.phone)}</b>
            <span class="status">${esc(x.status)}</span>
          </div>
          <p>العميل: ${esc(x.email)} · UID: ${esc(x.ownerUid)}</p>
          <p>من: ${esc(x.pickup)} ← إلى: ${esc(x.dropoff)}</p>
          <p>الموعد: ${esc(x.when||'غير محدد')} · التفاصيل: ${esc(x.details||'لا توجد')}</p>
          <p>قرار العميل: ${x.customerDecision==='approved'?'موافق':x.customerDecision==='rejected'?'رافض':'لم يرد بعد'}</p>
          <div class="admin-controls">
            <input type="number" min="0" step="1" placeholder="السعر بالجنيه" value="${x.quote??''}" data-quote="${d.id}" data-owner="${esc(x.ownerUid)}">
            <select data-status="${d.id}" data-old-status="${esc(x.status)}">
              ${statuses.map(s=>`<option ${s===x.status?'selected':''}>${s}</option>`).join('')}
            </select>
            <button class="btn btn-primary" data-save="${d.id}">حفظ</button>
          </div>
        </article>`;
      }).join('');
  },e=>{
    console.error(e);
    $('adminOrders').innerHTML='<div class="notice">تعذر تحميل الطلبات. تأكد من نشر قواعد Firestore.</div>';
  });
}

$('adminOrders').addEventListener('click',async e=>{
  const b=e.target.closest('[data-save]');
  if(!b)return;

  const id=b.dataset.save;
  const quoteInput=document.querySelector(`[data-quote="${id}"]`);
  const statusInput=document.querySelector(`[data-status="${id}"]`);
  const raw=quoteInput.value;

  const quote=raw===''?null:Number(raw);

  if(quote!==null&&(!Number.isFinite(quote)||quote<0)){
    toast('اكتب سعر صحيح');
    return;
  }

  let status=statusInput.value;

  if(quote!==null&&status==='جديد'){
    status='بانتظار موافقة العميل';
  }

  try{
    const patch={
      quote,
      status,
      updatedAt:serverTimestamp()
    };

    if(status==='مكتمل'){
      if(quote===null){
        toast('لا يمكن إكمال الخدمة قبل تسجيل السعر النهائي.');
        return;
      }
      patch.finalPrice=quote;
      if(statusInput.dataset.oldStatus!=='مكتمل') patch.completedAt=serverTimestamp();
    }

    await updateDoc(doc(db,'bookings',id),patch);
    const noticeText=status==='بانتظار موافقة العميل'?'تم تحديد سعر طلبك، افتح طلباتي لمراجعة السعر.':status!==statusInput.dataset.oldStatus?'تم تحديث حالة طلبك إلى: '+status:'تم تحديث بيانات طلبك.';
    await createNotice({recipientRole:'customer',recipientUid:quoteInput.dataset.owner,bookingId:id,title:'تحديث على طلبك',body:noticeText});
    toast('تم حفظ التعديلات');
  }catch(err){
    console.error(err);
    toast('تعذر الحفظ. راجع قواعد Firestore.');
  }
});


let deferredInstallPrompt = null;
const installButton = $('installApp');
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installButton.classList.remove('hidden');
});
installButton.addEventListener('click', async () => {
  if (!deferredInstallPrompt) {
    toast('افتح قائمة Chrome ثم اختر إضافة إلى الشاشة الرئيسية أو تثبيت التطبيق.');
    return;
  }
  deferredInstallPrompt.prompt();
  const choice = await deferredInstallPrompt.userChoice;
  if (choice.outcome === 'accepted') toast('جاري تثبيت دشلوط إكسبريس.');
  deferredInstallPrompt = null;
  installButton.classList.add('hidden');
});
window.addEventListener('appinstalled', () => {
  installButton.classList.add('hidden');
  toast('تم تثبيت دشلوط إكسبريس على جهازك.');
});

if('serviceWorker' in navigator){
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
}
