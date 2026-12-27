# सेटअप गाइड

इसमें तीन हिस्से हैं। **हिस्सा 1 और 2 के लिए किसी key या पैसे की ज़रूरत नहीं है।** हिस्सा 3 तब करना है जब असली ग्राहकों को देना हो।

## 1. अपने कंप्यूटर पर चलाना

### पहले ये इंस्टॉल करें

| चीज़ | कहाँ से |
| --- | --- |
| Node.js 22.19 या नया | https://nodejs.org |
| FFmpeg | Windows: `winget install Gyan.FFmpeg`, Mac: `brew install ffmpeg`, Ubuntu: `sudo apt install ffmpeg` |
| Google Chrome | https://www.google.com/chrome |
| Docker Desktop | https://www.docker.com/products/docker-desktop (डेटाबेस और Redis के लिए) |

इंस्टॉल के बाद नया टर्मिनल खोलिए और `node -v` और `ffmpeg -version` चलाकर देख लीजिए।

### फिर ये चलाएँ

`quick-video` फ़ोल्डर में:

```bash
docker compose up -d

cd admin
npm install
npm run build
cd ..

cd server
npm install
npm run setup
npm run dev
```

`npm run setup` तीन काम करता है: `.env` फ़ाइल बनाता है (सारे सीक्रेट अपने आप भर जाते हैं), फ़ोटो का मॉडल (43 MB) डाउनलोड करता है, और Chrome देखता है। **एडमिन का पासवर्ड इसी समय स्क्रीन पर दिखता है**, और `.env` में `ADMIN_PASSWORD` में भी रहता है।

अगर आपके कंप्यूटर पर पहले से PostgreSQL या Redis चल रहा है (जैसे दूसरे प्रोजेक्ट का), तो पोर्ट टकराएगा। तब `docker-compose.yml` में बाईं तरफ़ वाला पोर्ट बदलिए (जैसे `5433:5432`) और `.env` के `DATABASE_URL` या `REDIS_URL` में भी वही लिखिए।

### खोलकर देखें

- एडमिन पैनल: http://localhost:4000/admin/
- ऐप का ब्राउज़र वाला रूप: दूसरे टर्मिनल में `cd mobile`, `npm install`, `npm run web`

लॉगिन का कोड स्क्रीन पर ही दिख जाएगा, SMS नहीं जाता।

### क्या ध्यान रखें

- एक रील बनने में 4-core कंप्यूटर पर लगभग ढाई मिनट लगते हैं।
- मुफ़्त सेटिंग में कैप्शन उन्हीं लाइनों से बनते हैं जो ऐप पढ़ने को देता है। अगर कोई अपनी मर्ज़ी से बोले, तो असली आवाज़ सुनने के लिए Sarvam की key चाहिए (हिस्सा 3)।

## 2. अपने फ़ोन पर चलाना

फ़ोन और कंप्यूटर एक ही Wi-Fi पर हों।

1. कंप्यूटर का पता देखें: Windows में `ipconfig` (IPv4 Address), Mac में `ipconfig getifaddr en0`। मान लीजिए `192.168.1.5`।
2. `.env` में `API_PUBLIC_URL=http://192.168.1.5:4000` लिखकर सर्वर दोबारा चलाइए।
3. ऐप फ़ोन में डालिए:
   - **APK से:** टेस्ट APK इंस्टॉल करें। लॉगिन स्क्रीन पर "सर्वर का पता (टेस्ट)" दबाकर `http://192.168.1.5:4000` लिखें।
   - **खुद बनाकर (Android):** Android Studio इंस्टॉल करें, फ़ोन USB से जोड़ें, फिर `cd mobile` और `npx expo run:android`।
   - **iPhone:** Mac और Xcode चाहिए, फिर `npx expo run:ios --device`। Mac न हो तो हिस्सा 3 का EAS वाला तरीका।
4. न जुड़े तो Windows Firewall में Node.js को अनुमति दीजिए।

### APK खुद बनाना (बिना Android Studio के)

```bash
cd mobile
npm install
npx eas-cli login
npx eas-cli init
npx eas-cli build --platform android --profile preview
```

बनने पर APK डाउनलोड का लिंक मिलता है। पहली बार keystore पूछे तो "Yes" दबाइए।

### वेबसाइट चलाना, और उससे APK डाउनलोड करवाना

1. सर्वर चालू रखिए (हिस्सा 1 का `npm run dev`)। साइन इन उसी से होता है।
2. APK की फ़ाइल का नाम `quick-video.apk` रखकर उसे `website/public/download/` में डालिए (`download` फ़ोल्डर न हो तो बना लीजिए)। यह फ़ाइल Git में नहीं जाती।
3. नए टर्मिनल में:

```bash
cd website
npm install
npm run dev
```

4. http://localhost:5180 खोलिए। **Sign in** दबाइए, मोबाइल नंबर लिखिए, स्क्रीन पर दिखा टेस्ट कोड डालिए, फिर **Download for Android**।
5. फ़ोन से खोलने के लिए `npm run dev -- --host` चलाइए और फ़ोन में `http://192.168.1.5:5180` खोलिए (अपने कंप्यूटर का पता लिखिए)।
6. ऐप की लॉगिन स्क्रीन पर "सर्वर का पता (टेस्ट)" में `http://192.168.1.5:4000` लिखिए।

**इंटरनेट पर डालने के लिए:** `website/.env.example` से `website/.env` बनाइए और `VITE_API_URL` में सर्वर का पता लिखिए। APK कहीं और रखा हो तो `VITE_APK_URL`, और संपर्क के लिए `VITE_CONTACT_EMAIL` भरिए। फिर `npm run build` चलाकर `dist` फ़ोल्डर किसी भी static hosting पर डालिए। सर्वर की `.env` में `CORS_ORIGINS` में वेबसाइट का पता भी जोड़िए (कॉमा लगाकर)।

## 3. असली ग्राहकों के लिए

हर key **`quick-video/.env`** में जाती है। `.env` को कभी Git में मत डालिए, और keys चैट में मत भेजिए।

### ज़रूरी, इसी क्रम में

| क्या | कहाँ से मिलेगा | `.env` में |
| --- | --- | --- |
| **SMS से लॉगिन** | https://msg91.com पर अकाउंट, फिर DLT पर कंपनी, sender और मैसेज रजिस्टर (भारत का नियम है, कुछ दिन लगते हैं), फिर OTP template | `SMS_PROVIDER=msg91`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` |
| **हिंदी आवाज़ से कैप्शन** | https://dashboard.sarvam.ai में API key | `STT_PROVIDER=sarvam`, `SARVAM_API_KEY` |
| **बात समझने वाला AI** | https://aistudio.google.com में API key, और मॉडल का नाम Google की मौजूदा सूची से | `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL` |
| **वीडियो रखने की जगह** | https://dash.cloudflare.com में R2, एक **private** bucket, फिर "Manage API tokens" से Object Read & Write वाला token | `STORAGE_PROVIDER=s3`, `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` |
| **सर्वर** | Ubuntu वाला VPS, कम से कम 4 CPU और 8 GB RAM | नीचे देखें |

ग्राहकों की बातें और फ़ोटो असली हैं, इसलिए Gemini का **paid** प्लान लीजिए और उसकी शर्तें पढ़ लीजिए।

### Firebase और नोटिफ़िकेशन ("रील तैयार है")

Firebase की ज़रूरत सिर्फ़ Android नोटिफ़िकेशन के लिए है। इसके बिना भी ऐप पूरा चलता है।

1. https://expo.dev पर मुफ़्त अकाउंट बनाइए। फिर `cd mobile` और `npx eas-cli login`, `npx eas-cli init`। जो project id मिले उसे `mobile/.env` में `EAS_PROJECT_ID` में लिखिए।
2. ऐप की अपनी id तय करके `mobile/.env` में `APP_ID` में लिखिए, जैसे `in.aapkicompany.quickvideo`। **स्टोर पर जाने के बाद यह कभी नहीं बदलती।**
3. https://console.firebase.google.com पर "Add project", फिर Android ऐप जोड़िए और **वही** `APP_ID` लिखिए।
4. `google-services.json` डाउनलोड करके अपने कंप्यूटर पर रखिए और उसका पता `GOOGLE_SERVICES_JSON` में लिखिए। Git में मत डालिए।
5. Firebase में Project settings, फिर Service accounts, फिर "Generate new private key"। यह फ़ाइल सर्वर पर नहीं, Expo पर जाती है: `npx eas-cli credentials` में Android, फिर "Google Service Account", फिर FCM V1।
6. iPhone के लिए Apple Developer अकाउंट चाहिए। `npx eas-cli credentials` में iOS चुनने पर push key Expo खुद बना देता है।
7. सर्वर की `.env` में `PUSH_PROVIDER=expo` लिखिए। expo.dev की "Access tokens" से token लेकर `EXPO_ACCESS_TOKEN` में डालिए।

### पेमेंट (Razorpay)

ग्राहक ऐप में "Buy" दबाता है, फ़ोन के ब्राउज़र में पेमेंट का पेज खुलता है, UPI, कार्ड या बैंक से पैसे देता है, और क्रेडिट अपने आप आ जाते हैं।

**पहले बिना अकाउंट के देखिए:** `.env` में `PAYMENTS_PROVIDER=mock` हो तो एक नकली बैंक खुलता है। उसमें पेमेंट पास, फ़ेल और देर से, तीनों आज़मा सकते हैं।

**फिर Razorpay की test keys से:**

1. https://dashboard.razorpay.com पर अकाउंट बनाइए और ऊपर **Test Mode** चुनिए।
2. Account & Settings, फिर API keys से key बनाइए। `.env` में `PAYMENTS_PROVIDER=razorpay`, `RAZORPAY_KEY_ID` और `RAZORPAY_KEY_SECRET` लिखिए।
3. Account & Settings, फिर Webhooks में नया webhook जोड़िए:
   - पता: `https://api.aapkisite.com/v1/payments/webhook`
   - Secret: एक लंबा पासवर्ड खुद बनाइए और वही `.env` के `RAZORPAY_WEBHOOK_SECRET` में लिखिए
   - Events: `payment.authorized`, `payment.captured`, `order.paid`, `refund.processed`, `refund.failed`, और `payment.dispute` वाले सभी
4. ऐप से खरीदकर देखिए। Test Mode में UPI id `success@razorpay` से पेमेंट पास होता है और `failure@razorpay` से फ़ेल।

**असली पैसे के लिए:** Razorpay में KYC पूरी कीजिए (PAN, बैंक खाता, और वेबसाइट पर शर्तें, privacy और refund के पेज माँगे जाते हैं)। फिर Live Mode में नई keys और नया webhook बनाकर `.env` में डालिए। `NODE_ENV=production` में test key डालने पर सर्वर चालू ही नहीं होगा, ताकि कोई मुफ़्त में क्रेडिट न ले सके। ग्राहक से Razorpay की फ़ीस अलग से लेने वाला विकल्प (customer fee bearer) बंद रखिए, नहीं तो रकम मेल नहीं खाएगी और क्रेडिट रुक जाएँगे।

**ज़रूरी, स्टोर का नियम:** Razorpay वाला तरीका उस ऐप के लिए है जो आप खुद लोगों को देते हैं (APK)। Google Play और App Store अपने ऐप में डिजिटल चीज़ बेचने पर अपना पेमेंट सिस्टम माँगते हैं, इसलिए स्टोर वाले बिल्ड में खरीद अपने आप छिपी रहती है। पूरी बात [MOBILE_RELEASE_GUIDE.md](MOBILE_RELEASE_GUIDE.md) में है।

### चाहें तो: एडमिन लॉगिन पर इंसान की जाँच

https://dash.cloudflare.com में Turnstile से दो keys मिलती हैं। Secret key `.env` के `TURNSTILE_SECRET_KEY` में, और site key `admin/.env` के `VITE_TURNSTILE_SITE_KEY` में। फिर `admin` में `npm run build` दोबारा चलाइए।

### सर्वर पर लगाना

```bash
sudo apt update && sudo apt install -y ffmpeg git redis-server postgresql
# Node.js 22 और Google Chrome उनकी अपनी साइट के तरीके से
cd quick-video/admin && npm ci && npm run build
cd ../server && npm ci && npm run setup && npm run migrate
sudo npm i -g pm2
pm2 start src/api.js --name qv-api
pm2 start src/worker.js --name qv-worker
pm2 save && pm2 startup
```

`.env` में ये बदलिए:

- `NODE_ENV=production` (इसके बाद टेस्ट लॉगिन और टेस्ट खरीद अपने आप बंद हो जाते हैं)
- `API_PUBLIC_URL=https://api.aapkisite.com`
- `CORS_ORIGINS=https://api.aapkisite.com`
- `TRUST_PROXY=true`, अगर आगे Nginx या Cloudflare है
- `PAYMENTS_PROVIDER=razorpay` और live keys, या `off`
- `ADMIN_EMAIL` और मज़बूत `ADMIN_PASSWORD`

आगे Nginx या Caddy से HTTPS लगाइए, और PostgreSQL का रोज़ backup रखिए। ज़्यादा ग्राहक होने पर दूसरा सर्वर लेकर उस पर सिर्फ़ `src/worker.js` चलाइए (वही database, Redis और R2)। रीलें अपने आप बँट जाएँगी।

### ऐप को स्टोर पर डालना

[MOBILE_RELEASE_GUIDE.md](MOBILE_RELEASE_GUIDE.md) देखिए।

## 4. एडमिन पैनल में क्या कर सकते हैं

- **Customers:** ग्राहक ढूँढना, जोड़ना, रोकना, क्रेडिट देना, और हर ग्राहक के फ़ीचर अलग से तय करना (दुकानें, वीडियो की लंबाई, फ़ोटो, स्टाइल, मुफ़्त बदलाव, watermark)
- **Pricing:** पैक के नाम, क्रेडिट और दाम, जो ऐप में तुरंत बदल जाते हैं। नए ग्राहक के मुफ़्त क्रेडिट, और ऐप में खरीद चालू या बंद करना
- **Payments:** किसने कितने पैसे दिए, 30 दिन की बिक्री, जिन पेमेंट में दिक्कत है, और **Return money** से पैसे लौटाना (सिर्फ़ बचे हुए क्रेडिट के, या पूरे)। पैसे लौटने से पहले क्रेडिट वापस ले लिए जाते हैं
- **Reels:** क्या बन रहा है, क्या फ़ेल हुआ और क्यों, दोबारा कोशिश
- **Settings:** सबके लिए फ़ीचर, और किसने कब क्या बदला

ग्राहक आपको सीधे पैसे दे, तो Customers में जाकर क्रेडिट हाथ से भी दे सकते हैं।

## 5. कुछ अटके तो

| क्या दिखा | क्या करें |
| --- | --- |
| `Settings are missing or wrong` | उसी के नीचे नाम लिखा होता है। `.env` में वही ठीक करें |
| `database connection` या `ECONNREFUSED` | `docker compose up -d` चलाएँ, Docker Desktop खुला हो |
| फ़ोन से "नेट नहीं चल रहा" | सर्वर का पता, Wi-Fi और Firewall देखें |
| रील "लाइन में" ही रहती है | worker चल रहा है या नहीं देखें (`npm run dev` दोनों चलाता है) |
| पैसे कटे पर क्रेडिट नहीं आए | सर्वर हर मिनट खुद Razorpay से पूछता है। तुरंत देखना हो तो एडमिन में Payments, फिर Not paid, फिर **Check now** |
| रील फ़ेल हुई | एडमिन में Reels, फिर Failed में वजह लिखी होती है |

टेस्ट चलाने के लिए एक अलग डेटाबेस चाहिए: `docker compose exec postgres createdb -U quickvideo quickvideo_test`, फिर `server` में `npm test`।
