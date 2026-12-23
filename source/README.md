# Fekra Studio
برنامج إدارة الاستوديو، شغال محلي على ويندوز من غير إنترنت.

- تشغيل للتطوير: `npm install` ثم `npm start`
- اختبارات الحسابات: `npm test`
- البيانات: `%APPDATA%\Fekra Studio\data`، والنسخ الاحتياطي: `Documents\Fekra Studio Backup`
- ملف التثبيت: package بـ `@electron/packager` لـ win32/x64، ثم `makensis -DSRC=<الفولدر> -DOUT=Setup.exe build/installer.nsi`
- الخط: Alexandria (رخصة OFL في `ui/fonts/LICENSE`)
