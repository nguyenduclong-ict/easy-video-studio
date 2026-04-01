#define MyAppName "Easy Video Studio"
#define MyAppExeName "EasyVideoStudio.exe"

[Setup]
AppId={{A90CBAF0-D18B-49E7-9AA0-8AF77E7A0D87}
AppName={#MyAppName}
AppVersion={#GetEnv("APP_VERSION")}
AppVerName={#MyAppName} {#GetEnv("APP_VERSION")}
AppPublisher=Easy Video Studio
DefaultDirName={localappdata}\Programs\EasyVideoStudio
DefaultGroupName={#MyAppName}
DisableDirPage=no
DisableProgramGroupPage=yes
OutputDir=..\dist\installer
OutputBaseFilename=EasyVideoStudio-Setup-{#GetEnv("APP_VERSION")}
Compression=lzma2/ultra64
SolidCompression=yes
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
WizardStyle=modern
UninstallDisplayIcon={app}\{#MyAppExeName}
SetupIconFile=..\src\resources\icon.ico
VersionInfoVersion={#GetEnv("APP_VERSION_NUMERIC")}
VersionInfoCompany=Easy Video Studio
VersionInfoDescription=Easy Video Studio Installer
VersionInfoProductName={#MyAppName}

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Additional shortcuts:"

[Files]
Source: "..\dist\app\EasyVideoStudio\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Dirs]
Name: "{localappdata}\EasyVideoStudio\runtime"
Name: "{localappdata}\EasyVideoStudio\runtime\artifacts"
Name: "{localappdata}\EasyVideoStudio\runtime\models"

[Icons]
Name: "{group}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent
