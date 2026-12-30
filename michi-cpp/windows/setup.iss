; Inno Setup script: makes michi-cpp/dist/MICHI-Setup.exe from michi-cpp/dist/MICHI (MICHI.exe and its "assets" folder).
;   iscc /DAppVersion=1.0.0 michi-cpp\windows\setup.iss
#ifndef AppVersion
  #define AppVersion "1.0.0"
#endif

[Setup]
AppId={{6D1C2B54-3F0E-4E0B-9C7A-4D4943484931}
AppName=MICHI
AppVersion={#AppVersion}
AppVerName=MICHI - 3-D Japanese Driving Game
AppPublisher=MICHI
AppPublisherURL=https://michi-driving-sim.vercel.app
AppUpdatesURL=https://michi-driving-sim.vercel.app/downloads
; Installed for the current user: no administrator password needed.
PrivilegesRequired=lowest
DefaultDirName={autopf}\MICHI
DisableProgramGroupPage=yes
DisableDirPage=auto
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.17763
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\MICHI.exe
LicenseFile=..\..\LICENSE
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
CloseApplications=yes
OutputDir=..\dist
OutputBaseFilename=MICHI-Setup

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "ja"; MessagesFile: "compiler:Languages\Japanese.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

; An update replaces the whole game folder, so nothing old is left behind.
[InstallDelete]
Type: filesandordirs; Name: "{app}\web"
Type: filesandordirs; Name: "{app}\assets"

[Files]
Source: "..\dist\MICHI\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\MICHI"; Filename: "{app}\MICHI.exe"
Name: "{autodesktop}\MICHI"; Filename: "{app}\MICHI.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\MICHI.exe"; Description: "{cm:LaunchProgram,MICHI}"; Flags: nowait postinstall skipifsilent
; After an update from inside the game, the new game opens by itself.
Filename: "{app}\MICHI.exe"; Flags: nowait; Check: Updating

[Code]
function Updating: Boolean;
begin
  Result := ExpandConstant('{param:MICHIUPDATE|0}') = '1';
end;

// Wait until the game that started this update has closed.
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  i: Integer;
begin
  Result := '';
  if Updating then
    for i := 1 to 120 do
      if CheckForMutexes('MICHI-game') then Sleep(250) else Break;
end;
