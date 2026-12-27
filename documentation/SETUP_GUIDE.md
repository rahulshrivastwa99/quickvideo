# Quick Video सेटअप गाइड

| आपको क्या करना है | कहाँ देखें |
| --- | --- |
| पूरा ऐप अपने कंप्यूटर पर चलाना | [हिस्सा 1](#1-अपने-कंप्यूटर-पर-चलाना) |
| IP address से फ़ोन में खोलना (APK के बिना) | [हिस्सा 2](#2-फ़ोन-में-चलाना-ip-address-से) |
| APK खुद बनाना | [हिस्सा 3](#3-apk-खुद-बनाना) |
| असली ग्राहकों के लिए keys, पेमेंट और सर्वर | [हिस्सा 4](#4-असली-ग्राहकों-के-लिए) |
| कुछ अटक गया | [हिस्सा 6](#6-कुछ-अटके-तो) |

**हिस्सा 1, 2 और 3 के लिए किसी key या पैसे की ज़रूरत नहीं है।**

ऐप के चार भाग हैं:

| भाग | पता | क्या है |
| --- | --- | --- |
| सर्वर | http://localhost:4000 | सारा काम यही करता है। यह हमेशा चालू रहना चाहिए |
| एडमिन पैनल | http://localhost:4000/admin/ | ग्राहक, दाम, पेमेंट। सर्वर के साथ अपने आप चलता है |
| ऐप | http://localhost:8081 | दुकानदार वाला ऐप |
| वेबसाइट | http://localhost:5180 | लोगों को दिखने वाली साइट। चाहें तो चलाएँ |

## 1. अपने कंप्यूटर पर चलाना

### 1.1 पहले ये इंस्टॉल करें

| चीज़ | कहाँ से |
| --- | --- |
| Git | https://git-scm.com |
| Node.js 22.19 या नया | https://nodejs.org |
| FFmpeg | Windows: `winget install Gyan.FFmpeg`, Mac: `brew install ffmpeg`, Ubuntu: `sudo apt install ffmpeg` |
| Google Chrome | https://www.google.com/chrome |
| Docker Desktop | https://www.docker.com/products/docker-desktop (डेटाबेस और Redis के लिए) |

इंस्टॉल के बाद Docker Desktop खोलिए और **नया** टर्मिनल खोलकर ये तीनों चलाइए। तीनों में version दिखना चाहिए:

```bash
node -v
ffmpeg -version
docker -v
```

Windows में **Command Prompt** इस्तेमाल कीजिए। PowerShell में `npm` पर "running scripts is disabled" लिखा आ सकता है।

### 1.2 कोड लाइए

Windows में फ़ोल्डर का रास्ता छोटा रखिए, जैसे `C:\qv`। लंबे रास्ते में बाद में APK बनाते समय गड़बड़ हो सकती है।

```bash
git clone https://github.com/rahulshrivastwa99/quickvideo.git qv
cd qv
```

### 1.3 सर्वर और एडमिन पैनल चलाइए (टर्मिनल 1)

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

`Worker is ready` दिखे तो सर्वर चल गया। यह टर्मिनल खुला रहने दीजिए।

### 1.4 ऐप चलाइए (टर्मिनल 2)

नया टर्मिनल खोलकर `qv` फ़ोल्डर में:

```bash
cd mobile
npm install
npm run web
```

http://localhost:8081 खोलिए। कोई भी 10 अंकों का नंबर लिखिए (6, 7, 8 या 9 से शुरू)। **SMS नहीं जाता, लॉगिन का कोड स्क्रीन पर ही दिखता है।**

### 1.5 वेबसाइट चलाइए, अगर देखनी हो (टर्मिनल 3)

```bash
cd website
npm install
npm run dev
```

http://localhost:5180 खोलिए।

### 1.6 बंद करना और अगली बार चलाना

बंद करने के लिए हर टर्मिनल में `Ctrl+C`, फिर `qv` फ़ोल्डर में `docker compose stop`। आपका डेटा बना रहता है।

अगली बार install या setup की ज़रूरत नहीं है। Docker Desktop खोलिए, फिर `qv` फ़ोल्डर में:

```bash
docker compose up -d
cd server
npm run dev
```

और दूसरे टर्मिनल में `cd mobile`, फिर `npm run web`।

### क्या ध्यान रखें

- एक रील बनने में 4-core कंप्यूटर पर लगभग ढाई मिनट लगते हैं।
- वीडियो में आवाज़ होनी चाहिए। बिना आवाज़ वाला वीडियो "The video has no sound" कहकर रुक जाता है, और क्रेडिट नहीं कटता।
- मुफ़्त सेटिंग में कैप्शन उन्हीं लाइनों से बनते हैं जो ऐप पढ़ने को देता है। अगर कोई अपनी मर्ज़ी से बोले, तो असली आवाज़ सुनने के लिए Sarvam की key चाहिए (हिस्सा 4)।
- नए ग्राहक को 1 मुफ़्त क्रेडिट मिलता है। और चाहिए तो एडमिन पैनल में Customers से दे दीजिए।

## 2. फ़ोन में चलाना, IP address से

इस तरीके में ऐप फ़ोन के Chrome में खुलता है। कुछ इंस्टॉल नहीं होता और APK नहीं चाहिए। **यह Android फ़ोन के लिए है।** iPhone में कैमरा और नई रील इस तरह नहीं चलेंगे।

**IP address कंप्यूटर का चाहिए, फ़ोन का नहीं।** सर्वर कंप्यूटर पर चलता है, और फ़ोन उस पते पर जाकर उसे खोलता है। दोनों एक ही Wi-Fi पर होने चाहिए।

### 2.1 कंप्यूटर का IP address देखिए

- **Windows:** `ipconfig` चलाइए और Wi-Fi वाले हिस्से में **IPv4 Address** देखिए
- **Mac:** `ipconfig getifaddr en0`
- **Ubuntu:** `hostname -I`

आगे हर जगह `192.168.1.5` लिखा है। **उसकी जगह अपना पता लिखिए।**

### 2.2 दो फ़ाइलों में यह पता लिखिए

**पहली:** `qv` फ़ोल्डर की `.env` में ये दो लाइनें ढूँढकर बदलिए:

```
API_PUBLIC_URL=http://192.168.1.5:4000
CORS_ORIGINS=http://localhost:5173,http://localhost:8081,http://192.168.1.5:8081
```

**दूसरी:** `mobile` फ़ोल्डर में `.env` नाम की नई फ़ाइल बनाकर उसमें यह लिखिए:

```
EXPO_PUBLIC_API_URL=http://192.168.1.5:4000
```

अब टर्मिनल 1 और 2 में `Ctrl+C` दबाकर `npm run dev` और `npm run web` दोबारा चलाइए।

### 2.3 Firewall में अनुमति दीजिए

Windows पूछे कि Node.js को अनुमति देनी है, तो **Private networks** पर टिक करके **Allow** दबाइए। घर के Wi-Fi को Windows की Wi-Fi settings में **Private network** रखिए।

जाँचने के लिए फ़ोन के Chrome में `http://192.168.1.5:4000/health` खोलिए। `{"ok":true}` दिखे तो फ़ोन कंप्यूटर तक पहुँच गया। न दिखे तो आगे मत बढ़िए, पहले [हिस्सा 6](#6-कुछ-अटके-तो) देखिए।

### 2.4 फ़ोन के Chrome में एक setting बदलिए (एक ही बार)

Chrome बिना `https` वाले पते पर कैमरा रोक देता है। **यह setting नहीं बदली तो ऐप खुलेगा, पर "Make a new reel" दबाने पर कुछ नहीं होगा।**

1. फ़ोन के Chrome में यह पता लिखिए: `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
2. डिब्बे में `http://192.168.1.5:8081` लिखिए।
3. उसके नीचे **Enabled** चुनिए।
4. नीचे आया **Relaunch** दबाइए।

यह सिर्फ़ आपके इसी पते के लिए है। टेस्ट पूरा होने पर इसे वापस **Default** कर दीजिए।

### 2.5 ऐप खोलिए

1. फ़ोन के Chrome में `http://192.168.1.5:8081` खोलिए। पहली बार थोड़ा समय लगता है।
2. मोबाइल नंबर लिखिए और स्क्रीन पर दिखा कोड डालिए।
3. **Make a new reel** दबाइए। कैमरा और माइक की अनुमति माँगे तो **Allow** दीजिए।
4. फ़ोन के होम स्क्रीन पर रखने के लिए Chrome के मेन्यू (तीन बिंदु) से **Add to Home screen** चुनिए।

वेबसाइट भी फ़ोन में देखनी हो तो `website` में `npm run dev -- --host` चलाइए और `http://192.168.1.5:5180` खोलिए।

**इस तरीके में क्या नहीं होगा:** नोटिफ़िकेशन नहीं आते, और टैब बंद करने पर दोबारा लॉगिन करना पड़ता है। ये दोनों APK में ठीक रहते हैं (नोटिफ़िकेशन के लिए हिस्सा 4 का Firebase भी चाहिए)।

## 3. APK खुद बनाना

दो तरीके हैं। पहला आसान है, दूसरे में सब कुछ आपके कंप्यूटर पर बनता है।

### तरीका A: Expo की website से (Android Studio के बिना)

https://expo.dev पर मुफ़्त अकाउंट बनाइए, फिर:

```bash
cd mobile
npm install
npx eas-cli login
npx eas-cli init
npx eas-cli build --platform android --profile preview
```

पहली बार keystore पूछे तो "Yes" दबाइए। बनने पर APK डाउनलोड का लिंक मिलता है। उसे फ़ोन में खोलकर इंस्टॉल कीजिए।

### तरीका B: अपने कंप्यूटर पर

एक बार की तैयारी:

1. **JDK 17** इंस्टॉल कीजिए। Windows: `winget install Microsoft.OpenJDK.17`। दूसरा version होने पर build रुक जाता है।
2. **Android Studio** इंस्टॉल कीजिए: https://developer.android.com/studio
3. उसमें **SDK Manager** खोलिए और **Android SDK Platform 37.0** और **Android SDK Build-Tools** पर टिक करके Apply दबाइए।
4. Windows में Environment Variables में `ANDROID_HOME` नाम से नया variable बनाइए और value में `%LOCALAPPDATA%\Android\Sdk` लिखिए। `Path` में `%LOCALAPPDATA%\Android\Sdk\platform-tools` जोड़िए।
5. नया टर्मिनल खोलिए और `java -version` और `adb --version` चलाकर देखिए।

फिर फ़ोन जोड़कर सीधे इंस्टॉल कीजिए:

1. फ़ोन की Settings में About phone खोलकर **Build number** सात बार दबाइए। फिर Developer options में **USB debugging** चालू कीजिए।
2. फ़ोन को USB से जोड़िए और फ़ोन पर आए सवाल में **Allow** दबाइए।
3. ये चलाइए:

```bash
cd mobile
npm install
npx expo run:android --device --variant release
```

पहली बार काफ़ी समय और कई GB जगह लगती है। APK की फ़ाइल यहाँ बनती है: `mobile/android/app/build/outputs/apk/release/app-release.apk`। यह टेस्ट के लिए है, Play Store के लिए नहीं।

### APK को सर्वर से जोड़ना

ऐप की लॉगिन स्क्रीन पर **Server address (test)** दबाइए, `http://192.168.1.5:4000` लिखिए और Save दबाइए। APK में हिस्सा 2.4 वाली Chrome setting की ज़रूरत नहीं है, पर हिस्सा 2.2 की पहली फ़ाइल और 2.3 ज़रूरी हैं।

### वेबसाइट से APK डाउनलोड करवाना

APK का नाम `quick-video.apk` रखकर उसे `website/public/download/` में डालिए (`download` फ़ोल्डर न हो तो बना लीजिए)। यह फ़ाइल Git में नहीं जाती। फिर वेबसाइट पर **Sign in** के बाद **Download for Android** से वह डाउनलोड होती है।

**वेबसाइट इंटरनेट पर डालने के लिए:** `website/.env.example` से `website/.env` बनाइए और `VITE_API_URL` में सर्वर का पता लिखिए। APK कहीं और रखा हो तो `VITE_APK_URL`, और संपर्क के लिए `VITE_CONTACT_EMAIL` भरिए। फिर `npm run build` चलाकर `dist` फ़ोल्डर किसी भी static hosting पर डालिए। सर्वर की `.env` में `CORS_ORIGINS` में वेबसाइट का पता भी जोड़िए (कॉमा लगाकर)।

**iPhone:** Mac और Xcode चाहिए, फिर `npx expo run:ios --device`। Mac न हो तो तरीका A में `--platform ios`, जिसके लिए Apple Developer अकाउंट चाहिए।

## 4. असली ग्राहकों के लिए

हर key **`.env`** में जाती है। `.env` को कभी Git में मत डालिए, और keys चैट में मत भेजिए।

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

**ज़रूरी, स्टोर का नियम:** Razorpay वाला तरीका उस ऐप के लिए है जो आप खुद लोगों को देते हैं (APK)। Google Play और App Store अपने ऐप में डिजिटल चीज़ बेचने पर अपना पेमेंट सिस्टम माँगते हैं, इसलिए स्टोर वाले बिल्ड में खरीद अपने आप छिपी रहती है। पूरी बात [MOBILE_RELEASE_GUIDE.md](../docs/MOBILE_RELEASE_GUIDE.md) में है।

### चाहें तो: एडमिन लॉगिन पर इंसान की जाँच

https://dash.cloudflare.com में Turnstile से दो keys मिलती हैं। Secret key `.env` के `TURNSTILE_SECRET_KEY` में, और site key `admin/.env` के `VITE_TURNSTILE_SITE_KEY` में। फिर `admin` में `npm run build` दोबारा चलाइए।

### सर्वर पर लगाना

```bash
sudo apt update && sudo apt install -y ffmpeg git redis-server postgresql
# Node.js 22 और Google Chrome उनकी अपनी साइट के तरीके से
cd admin && npm ci && npm run build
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

[MOBILE_RELEASE_GUIDE.md](../docs/MOBILE_RELEASE_GUIDE.md) देखिए।

## 5. एडमिन पैनल में क्या कर सकते हैं

- **Customers:** ग्राहक ढूँढना, जोड़ना, रोकना, क्रेडिट देना, और हर ग्राहक के फ़ीचर अलग से तय करना (दुकानें, वीडियो की लंबाई, फ़ोटो, स्टाइल, मुफ़्त बदलाव, watermark)
- **Pricing:** पैक के नाम, क्रेडिट और दाम, जो ऐप में तुरंत बदल जाते हैं। नए ग्राहक के मुफ़्त क्रेडिट, और ऐप में खरीद चालू या बंद करना
- **Payments:** किसने कितने पैसे दिए, 30 दिन की बिक्री, जिन पेमेंट में दिक्कत है, और **Return money** से पैसे लौटाना (सिर्फ़ बचे हुए क्रेडिट के, या पूरे)। पैसे लौटने से पहले क्रेडिट वापस ले लिए जाते हैं
- **Reels:** क्या बन रहा है, क्या फ़ेल हुआ और क्यों, दोबारा कोशिश
- **Settings:** सबके लिए फ़ीचर, और किसने कब क्या बदला

ग्राहक आपको सीधे पैसे दे, तो Customers में जाकर क्रेडिट हाथ से भी दे सकते हैं।

## 6. कुछ अटके तो

| क्या दिखा | क्या करें |
| --- | --- |
| `Settings are missing or wrong` | उसी के नीचे नाम लिखा होता है। `.env` में वही ठीक करें |
| `database connection` या `ECONNREFUSED` | `docker compose up -d` चलाएँ, Docker Desktop खुला हो |
| `port is already allocated` या पोर्ट टकराया | दूसरे प्रोजेक्ट का PostgreSQL या Redis चल रहा है। उसे बंद करें, या `docker-compose.yml` में बाईं तरफ़ का पोर्ट बदलें (जैसे `127.0.0.1:5433:5432`) और `.env` के `DATABASE_URL` या `REDIS_URL` में भी वही लिखें |
| फ़ोन में `/health` नहीं खुलता | दोनों एक ही Wi-Fi पर हों (Guest Wi-Fi नहीं), IP कंप्यूटर का हो, सर्वर चालू हो, Firewall में Node.js को अनुमति हो, और VPN बंद हो |
| `/health` खुलता है पर ऐप में "No internet" (नेट नहीं चल रहा) | हिस्सा 2.2 की दोनों फ़ाइलें देखें, फिर सर्वर और ऐप दोबारा चलाएँ। लॉगिन स्क्रीन पर **Server address (test)** में भी सही पता हो |
| फ़ोन में "Make a new reel" या कैमरा नहीं चलता | हिस्सा 2.4 की Chrome setting देखें। पता `http://` और `:8081` के साथ बिल्कुल वही हो |
| कल चल रहा था, आज फ़ोन नहीं जुड़ता | कंप्यूटर का IP बदल गया होगा। हिस्सा 2.1 से दोबारा देखें और नया पता सब जगह लिखें |
| रील "लाइन में" ही रहती है | worker चल रहा है या नहीं देखें (`npm run dev` दोनों चलाता है) |
| पैसे कटे पर क्रेडिट नहीं आए | सर्वर हर मिनट खुद Razorpay से पूछता है। तुरंत देखना हो तो एडमिन में Payments, फिर Not paid, फिर **Check now** |
| रील फ़ेल हुई | एडमिन में Reels, फिर Failed में वजह लिखी होती है |

टेस्ट चलाने के लिए एक अलग डेटाबेस चाहिए: `docker compose exec postgres createdb -U quickvideo quickvideo_test`, फिर `server` में `npm test`।
