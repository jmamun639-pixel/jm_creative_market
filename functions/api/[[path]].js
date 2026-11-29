
const J=(d,s=200,h={})=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json',...h}});
const S=(v,n=500)=>String(v??'').slice(0,n);
const IMG=/^data:image\/(webp|jpeg|png);base64,/;
const im=v=>v&&IMG.test(v)&&v.length<450000?v:null;

async function sign(env,m){
  const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(m)))].map(b=>b.toString(16).padStart(2,'0')).join('');
}

async function authed(rq,env){
  const m=(rq.headers.get('cookie')||'').match(/jm=(\d+)\.([a-f0-9]+)/);
  return !!(m&&+m[1]>Date.now()&&m[2]===await sign(env,m[1]));
}

export async function onRequest({request:rq,env,params}){
  const raw=params.path||'';
  const p=Array.isArray(raw)?raw:String(raw).split('/').filter(Boolean);
  const m=rq.method,db=env.DB;
  const b=m==='POST'?await rq.json().catch(()=>({})):{};
  const q=(s,...a)=>db.prepare(s).bind(...a);
  const all=async(s,...a)=>(await q(s,...a).all()).results;
  const url=new URL(rq.url);

  try{

    // PUBLIC PRODUCTS
    if(m==='GET'&&p[0]==='products'){
      const t=`%${url.searchParams.get('q')||''}%`;
      const c=`%${url.searchParams.get('cat')||''}%`;
      return J(await all(
        "SELECT id,name,price,location,category,CASE WHEN image IS NOT NULL AND image!='' THEN '/api/img/p/'||id ELSE '' END AS image FROM products WHERE visible=1 AND (name LIKE ? OR location LIKE ? OR category LIKE ?) AND category LIKE ? ORDER BY id DESC",
        t,t,t,c
      ));
    }

    if(m==='GET'&&p[0]==='product'){
      return J(await q(
        "SELECT id,name,price,location,category,description,seller_name,seller_email,seller_phone,seller_id,created,CASE WHEN image IS NOT NULL AND image!='' THEN '/api/img/p/'||id ELSE '' END AS image FROM products WHERE id=?",
        p[1]
      ).first());
    }

    if(m==='GET'&&p[0]==='cats'){
      return J((await all("SELECT name FROM categories ORDER BY rowid")).map(r=>r.name));
    }

    if(m==='GET'&&p[0]==='portfolio'){
      return J(await all("SELECT id,title,type FROM portfolio ORDER BY id DESC"));
    }

    if(m==='GET'&&p[0]==='settings'){
      const r=await all("SELECT k,v FROM settings WHERE k IN('banner_title','banner_sub','banner_img')");
      const o={};
      r.forEach(x=>o[x.k]=x.k==='banner_img'?1:x.v);
      return J(o);
    }

    // PUBLIC APPROVED REVIEWS
    if(m==='GET'&&p[0]==='reviews'){
      return J(await all(
        "SELECT id,name,rating,message,created_at FROM reviews WHERE status='approved' ORDER BY id DESC LIMIT 50"
      ));
    }

    // CUSTOMER SUBMITS REVIEW
    if(m==='POST'&&p[0]==='reviews'){
      const name=S(b.name,100).trim();
      const message=S(b.message,1000).trim();
      const rating=Number(b.rating);

      if(!name||!message||!Number.isInteger(rating)||rating<1||rating>5){
        return J({error:'নাম, মন্তব্য ও সঠিক রেটিং দিন'},400);
      }

      const n=(await q("SELECT COUNT(*) c FROM reviews WHERE status='pending'").first()).c;
      if(n>=300)return J({error:'পরে চেষ্টা করুন'},429);

      await q(
        "INSERT INTO reviews(name,rating,message,status) VALUES(?,?,?,'pending')",
        name,rating,message
      ).run();

      return J({ok:1,message:'রিভিউ জমা হয়েছে। অনুমোদনের পর প্রকাশ হবে।'});
    }

    // IMAGE ROUTES
    if(m==='GET'&&p[0]==='img'){
      const T={p:'products',f:'portfolio',s:'submissions'}[p[1]];
      if(!T||(T==='submissions'&&!await authed(rq,env))){
        return new Response('',{status:404});
      }

      const r=await q(`SELECT image FROM ${T} WHERE id=?`,p[2]).first();
      if(!r||!r.image)return new Response('',{status:404});

      const [h,d]=r.image.split(',');
      return new Response(Uint8Array.from(atob(d),c=>c.charCodeAt(0)),{
        headers:{
          'content-type':h.match(/:(.*?);/)[1],
          'cache-control':'public,max-age=3600'
        }
      });
    }

    if(m==='GET'&&p[0]==='banner'){
      const r=await q("SELECT v FROM settings WHERE k='banner_img'").first();
      if(!r)return new Response('',{status:404});

      const [h,d]=r.v.split(',');
      return new Response(Uint8Array.from(atob(d),c=>c.charCodeAt(0)),{
        headers:{
          'content-type':h.match(/:(.*?);/)[1],
          'cache-control':'public,max-age=600'
        }
      });
    }

    // CUSTOMER INQUIRY
    if(m==='POST'&&p[0]==='inquiry'){
      if(!b.name||!b.message)return J({error:'তথ্য দিন'},400);

      await q(
        "INSERT INTO inquiries(name,phone,message) VALUES(?,?,?)",
        S(b.name,100),S(b.phone,30),S(b.message,1500)
      ).run();

      return J({ok:1});
    }

    // PRODUCT SUBMISSION
    if(m==='POST'&&p[0]==='submit'){
      if(!b.name||!b.seller_name||!b.seller_phone){
        return J({error:'প্রয়োজনীয় তথ্য দিন'},400);
      }

      const n=(await q("SELECT COUNT(*) c FROM submissions WHERE status='pending'").first()).c;
      if(n>300)return J({error:'পরে চেষ্টা করুন'},429);

      await q(
        "INSERT INTO submissions(name,price,location,category,description,seller_name,seller_phone,image) VALUES(?,?,?,?,?,?,?,?)",
        S(b.name,150),S(b.price,50),S(b.location,100),S(b.category,60),
        S(b.description,2000),S(b.seller_name,100),S(b.seller_phone,30),im(b.image)
      ).run();

      return J({ok:1});
    }

    // ADMIN LOGIN
    if(m==='POST'&&p[0]==='login'){
      if(!env.ADMIN_PASSWORD||!env.SECRET||b.password!==env.ADMIN_PASSWORD){
        return J({error:'ভুল পাসওয়ার্ড'},401);
      }

      const e=Date.now()+864e5*7;
      return J({ok:1},200,{
        'set-cookie':`jm=${e}.${await sign(env,String(e))}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=604800`
      });
    }

    if(p[0]!=='admin')return J({error:'not found'},404);
    if(!await authed(rq,env))return J({error:'unauthorized'},401);

    // ADMIN ROUTES
    const k=p[1],id=p[2];

    if(m==='GET'&&k==='check')return J({ok:1});

    if(m==='GET'&&k==='products'){
      return J(await all("SELECT id,name,price,location,category,description,seller_name,seller_phone,visible FROM products ORDER BY id DESC"));
    }

    if(m==='GET'&&k==='submissions'){
      return J(await all("SELECT id,name,price,location,category,description,seller_name,seller_phone FROM submissions WHERE status='pending' ORDER BY id DESC"));
    }

    if(m==='GET'&&k==='inquiries'){
      return J(await all("SELECT * FROM inquiries ORDER BY id DESC LIMIT 200"));
    }

    // ADMIN: PENDING REVIEWS
    if(m==='GET'&&k==='reviews'){
      return J(await all(
        "SELECT id,name,rating,message,created_at FROM reviews WHERE status='pending' ORDER BY id DESC"
      ));
    }

    // ADMIN: APPROVE REVIEW
    if(m==='POST'&&k==='review-approve'){
      if(!b.id)return J({error:'রিভিউ আইডি দিন'},400);
      await q("UPDATE reviews SET status='approved' WHERE id=?",b.id).run();
      return J({ok:1});
    }

    // ADMIN: REJECT REVIEW
    if(m==='POST'&&k==='review-reject'){
      if(!b.id)return J({error:'রিভিউ আইডি দিন'},400);
      await q("UPDATE reviews SET status='rejected' WHERE id=?",b.id).run();
      return J({ok:1});
    }

    // ADD OR UPDATE PRODUCT
    if(m==='POST'&&k==='product'){
      const v=[
        S(b.name,150),S(b.price,50),S(b.location,100),S(b.category,60),
        S(b.description,2000),S(b.seller_name,100),S(b.seller_phone,30),
        b.visible?1:0,im(b.image)
      ];

      if(b.id){
        await q(
          "UPDATE products SET name=?,price=?,location=?,category=?,description=?,seller_name=?,seller_phone=?,visible=?,image=COALESCE(?,image) WHERE id=?",
          ...v,b.id
        ).run();
      }else{
        await q(
          "INSERT INTO products(name,price,location,category,description,seller_name,seller_phone,visible,image) VALUES(?,?,?,?,?,?,?,?,?)",
          ...v
        ).run();
      }

      return J({ok:1});
    }

    if(m==='POST'&&k==='toggle'){
      await q("UPDATE products SET visible=1-visible WHERE id=?",b.id).run();
      return J({ok:1});
    }

    if(m==='DELETE'&&k==='product'){
      await q("DELETE FROM products WHERE id=?",id).run();
      return J({ok:1});
    }

    if(m==='POST'&&k==='cat'){
      if(b.name)await q("INSERT OR IGNORE INTO categories VALUES(?)",S(b.name,60)).run();
      return J({ok:1});
    }

    if(m==='DELETE'&&k==='cat'){
      await q("DELETE FROM categories WHERE name=?",decodeURIComponent(id)).run();
      return J({ok:1});
    }

    // APPROVE PRODUCT SUBMISSION
    if(m==='POST'&&k==='approve'){
      await db.batch([
        q("INSERT INTO products(name,price,location,category,description,seller_name,seller_phone,image,visible) SELECT name,price,location,category,description,seller_name,seller_phone,image,1 FROM submissions WHERE id=?",b.id),
        q("UPDATE submissions SET status='approved' WHERE id=?",b.id)
      ]);
      return J({ok:1});
    }

    if(m==='POST'&&k==='reject'){
      await q("DELETE FROM submissions WHERE id=?",b.id).run();
      return J({ok:1});
    }

    if(m==='DELETE'&&k==='inquiry'){
      await q("DELETE FROM inquiries WHERE id=?",id).run();
      return J({ok:1});
    }

    if(m==='POST'&&k==='portfolio'){
      await q(
        "INSERT INTO portfolio(title,type,image) VALUES(?,?,?)",
        S(b.title,150),S(b.type,60),im(b.image)
      ).run();
      return J({ok:1});
    }

    if(m==='DELETE'&&k==='portfolio'){
      await q("DELETE FROM portfolio WHERE id=?",id).run();
      return J({ok:1});
    }

    if(m==='POST'&&k==='settings'){
      const st=[];

      for(const x of ['banner_title','banner_sub']){
        if(b[x]!=null)st.push(q("INSERT OR REPLACE INTO settings VALUES(?,?)",x,S(b[x],200)));
      }

      if(im(b.banner_img)){
        st.push(q("INSERT OR REPLACE INTO settings VALUES('banner_img',?)",b.banner_img));
      }

      if(st.length)await db.batch(st);
      return J({ok:1});
    }

    return J({error:'not found'},404);

  }catch(e){
    return J({error:'সার্ভার ত্রুটি'},500);
  }
}
