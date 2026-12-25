; يتبني بـ: makensis -DSRC=<فولدر البرنامج> -DOUT=<ملف التثبيت> build/installer.nsi
; النسخة الصغيرة: زود -DWEB=<فولدر فيه 7za.exe و INetC.dll>، وبتنزّل محرك Electron الرسمي وقت التثبيت
Unicode true
!ifdef WEB
  !addplugindir /x86-unicode "${WEB}"
  !define ENGINE "electron-v45.8.2-win32-x64.zip"
  !define ENGINE_SHA "995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3"
  !ifndef ENGINE_URL
    !define ENGINE_URL "https://github.com/electron/electron/releases/download/v45.8.2"
  !endif
!endif
!include "StrFunc.nsh"
${StrStr}
!include "MUI2.nsh"
!include "x64.nsh"
Name "Fekra Studio"
OutFile "${OUT}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\Fekra Studio"
InstallDirRegKey HKCU "Software\Fekra Studio" "dir"
SetCompressor /SOLID lzma
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Fekra Studio"
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Fekra Studio.exe"
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Arabic"
VIProductVersion "1.8.2.0"
VIAddVersionKey /LANG=${LANG_ARABIC} "ProductName" "Fekra Studio"
VIAddVersionKey /LANG=${LANG_ARABIC} "FileDescription" "Fekra Studio Setup"
VIAddVersionKey /LANG=${LANG_ARABIC} "FileVersion" "1.8.2"
VIAddVersionKey /LANG=${LANG_ARABIC} "LegalCopyright" "Fekra Studio"
Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "البرنامج محتاج ويندوز 10 أو 11 نسخة 64-bit."
    Abort
  ${EndIf}
FunctionEnd
Section
!ifdef WEB
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "${WEB}/7za.exe"
  File "${WEB}/rcedit.exe"
  File "/oname=app.ico" "icon.ico"
  download:
  DetailPrint "بننزّل باقي ملفات البرنامج (حوالي 150 ميجا)..."
  INetC::get /CAPTION "Fekra Studio" /RESUME "النت فصل. نكمّل التنزيل؟" "${ENGINE_URL}/${ENGINE}" "$PLUGINSDIR\engine.zip" /END
  Pop $1
  ${If} $1 != "OK"
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "التنزيل ماكملش ($1). اتأكد إن النت شغال وجرب تاني." /SD IDCANCEL IDRETRY download
    SetErrorLevel 2
    Abort "التنزيل ماكملش"
  ${EndIf}
  DetailPrint "بنتأكد إن الملفات سليمة..."
  nsExec::ExecToStack '"$PLUGINSDIR\7za.exe" h -scrcSHA256 "$PLUGINSDIR\engine.zip"'
  Pop $1
  Pop $2
  ${StrStr} $3 "$2" "${ENGINE_SHA}"
  ${If} $3 == ""
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "الملفات نزلت ناقصة. ننزّلها تاني؟" /SD IDCANCEL IDRETRY download
    SetErrorLevel 3
    Abort "الملفات مش سليمة"
  ${EndIf}
!endif
  ; لو البرنامج مفتوح، نطلب قفله بدل ما نستبدل ملفات شغالة
  retry:
  ClearErrors
  ${If} ${FileExists} "$INSTDIR\Fekra Studio.exe"
    FileOpen $0 "$INSTDIR\Fekra Studio.exe" a
    ${If} ${Errors}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "اقفل Fekra Studio الأول، وبعدين دوس إعادة المحاولة." /SD IDCANCEL IDRETRY retry
      Abort
    ${EndIf}
    FileClose $0
  ${EndIf}
  SetOutPath "$INSTDIR"
!ifdef WEB
  DetailPrint "بنثبّت البرنامج..."
  nsExec::ExecToLog '"$PLUGINSDIR\7za.exe" x -y -bd "-o$INSTDIR" "$PLUGINSDIR\engine.zip"'
  Pop $1
  ClearErrors
  Delete "$INSTDIR\Fekra Studio.exe"
  Rename "$INSTDIR\electron.exe" "$INSTDIR\Fekra Studio.exe"
  ${If} ${Errors}
  ${OrIf} $1 != 0
    MessageBox MB_ICONSTOP "التثبيت ماكملش. اتأكد إن في مساحة فاضية 500 ميجا، وشغّل الملف تاني." /SD IDOK
    SetErrorLevel 4
    Abort "التثبيت ماكملش"
  ${EndIf}
  ; المحرك بينزل بأيقونة Electron، فبنحط أيقونتنا واسمنا جوه الملف نفسه. لو ماتمش، البرنامج بيشتغل عادي
  nsExec::ExecToLog '"$PLUGINSDIR\rcedit.exe" "$INSTDIR\Fekra Studio.exe" --set-icon "$PLUGINSDIR\app.ico" --set-version-string FileDescription "Fekra Studio" --set-version-string ProductName "Fekra Studio" --set-version-string CompanyName "Fekra Studio"'
  Pop $1
  DetailPrint "الأيقونة: $1"
  Delete "$INSTDIR\resources\default_app.asar"
  Delete "$PLUGINSDIR\engine.zip"
  SetOutPath "$INSTDIR\resources"
  File "${SRC}/resources/app.asar"
  File "${SRC}/resources/admin.json"
  SetOutPath "$INSTDIR"
!else
  File /r "${SRC}/*.*"
!endif
  File "/oname=fekra.ico" "icon.ico"
  Delete "$INSTDIR\icon.ico"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\Fekra Studio.lnk" "$INSTDIR\Fekra Studio.exe" "" "$INSTDIR\fekra.ico"
  CreateShortCut "$SMPROGRAMS\Fekra Studio.lnk" "$INSTDIR\Fekra Studio.exe" "" "$INSTDIR\fekra.ico"
  WriteRegStr HKCU "Software\Fekra Studio" "dir" "$INSTDIR"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x1000, p 0, p 0)' ; ويندوز يعيد قراءة الأيقونات
  WriteRegStr HKCU "${UN}" "DisplayName" "Fekra Studio"
  WriteRegStr HKCU "${UN}" "DisplayVersion" "1.8.2"
  WriteRegStr HKCU "${UN}" "Publisher" "Fekra Studio"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\fekra.ico"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
; بيانات العملاء في AppData والنسخ في Documents بتفضل زي ما هي
Section "Uninstall"
  Delete "$DESKTOP\Fekra Studio.lnk"
  Delete "$SMPROGRAMS\Fekra Studio.lnk"
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.*"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${UN}"
  DeleteRegKey HKCU "Software\Fekra Studio"
SectionEnd
