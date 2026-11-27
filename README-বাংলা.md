# JM Creative Market – ডিপ্লয় গাইড (সম্পূর্ণ ফ্রি, কার্ড লাগবে না)

⚠️ গুরুত্বপূর্ণ: Cloudflare-এর "Direct Upload/ZIP" পদ্ধতিতে ব্যাকএন্ড (functions) চলে না। তাই GitHub ব্যবহার করতে হবে (ফ্রি)।

## ধাপ ১: GitHub-এ আপলোড
1. github.com-এ ফ্রি অ্যাকাউন্ট খুলুন → New repository (নাম: jm-market)।
2. "uploading an existing file" চাপুন → ZIP আনজিপ করে ভেতরের সব ফোল্ডার/ফাইল (public, functions, schema.sql, wrangler.toml) ড্র্যাগ করুন → Commit।

## ধাপ ২: ডাটাবেস (D1)
1. dash.cloudflare.com → Storage & Databases → D1 → Create database, নাম: jm-market-db।
2. Console ট্যাবে schema.sql ফাইলের লেখা কপি-পেস্ট করে Execute চাপুন।
3. ডাটাবেসের ID কপি করে GitHub-এ wrangler.toml ফাইলে database_id-এর জায়গায় বসান।

## ধাপ ৩: Pages
1. Workers & Pages → Create → Pages → Connect to Git → jm-market বেছে নিন।
2. Build command ফাঁকা রাখুন; Build output directory: public → Save and Deploy।
3. Settings → Variables and Secrets-এ দুটি Secret দিন: ADMIN_PASSWORD (আপনার শক্ত পাসওয়ার্ড), SECRET (লম্বা এলোমেলো লেখা, ৩২+ অক্ষর)।
4. Settings → Bindings → Add → D1 database → Variable name: DB → আপনার ডাটাবেস।
5. Deployments থেকে Retry deployment করুন।

## ব্যবহার
- সাইট: yourname.pages.dev, অ্যাডমিন: yourname.pages.dev/admin.html
- Adsterra: public/index.html-এ `Adsterra` কমেন্ট লেখা জায়গায় কোড বসান।

## যা এখনো নেই / সীমাবদ্ধতা
- ছবি D1 ডাটাবেসে সংকুচিত (~800px) আকারে থাকে (R2 কার্ড চায়, তাই এড়ানো হয়েছে)। প্রতি পণ্যে ১টি ছবি।
- লগইনে ব্রুট-ফোর্স রেট লিমিট নেই; লম্বা পাসওয়ার্ড দিন (Cloudflare WAF ফ্রি rate-limit যোগ করা যায়)।
- বিক্রেতার আলাদা লগইন নেই; ফর্ম জমা → আপনি অ্যাপ্রুভ করেন।
- Sitemap, পণ্যের একাধিক ছবি, ছবিসহ আলাদা ক্যাটাগরি পেজ পরের ধাপে।
