Signal Multi Sender - Android starter project

Yeh app background mein repeat reminder schedule karta hai aur message ko Signal ke share screen mein manually bhejne ka shortcut deta hai.

Important:
- Signal ka official third-party API groups mein automatic bulk sending allow nahi karta.
- App bina user action ke groups mein messages nahi bhejta.
- Android WorkManager battery/OS ke hisaab se reminders delay kar sakta hai; exact minute guarantee nahi.
- Force Stop karne par Android background work rok sakta hai. Uninstall hone par app aur schedule remove ho jaate hain.

APK GitHub Actions se build hoga. Workflow root repository ke .github/workflows folder mein hai.
