// Updating on Windows: the new installer runs by itself, waits until the game has closed, replaces it and opens the new one.
#include "update.h"
#include <windows.h>
#include <bcrypt.h>
#include <shellapi.h>
#include <winhttp.h>
#include <fstream>
#include <vector>
namespace fs = std::filesystem;

namespace sys {
const char *const PACKAGE = "MICHI-Setup.exe", *const NOTE = "update-windows.txt";

struct Net { // closes itself
  HINTERNET h = nullptr;
  ~Net() { if (h) WinHttpCloseHandle(h); }
};
bool fetch(const std::string &url, const fs::path &file, int64_t limit, std::atomic<int64_t> &got, const std::atomic<bool> &stop) {
  const std::wstring u(url.begin(), url.end());
  wchar_t host[256], path[1024];
  URL_COMPONENTS c{};
  c.dwStructSize = sizeof c, c.lpszHostName = host, c.dwHostNameLength = 256, c.lpszUrlPath = path, c.dwUrlPathLength = 1024;
  if (!WinHttpCrackUrl(u.c_str(), 0, 0, &c)) return false;
  std::ofstream out(file, std::ios::binary | std::ios::trunc);
  Net s, k, r;
  if (!out || !(s.h = WinHttpOpen(L"MICHI", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0))) return false;
  WinHttpSetTimeouts(s.h, 15000, 15000, 25000, 25000);
  DWORD tls = WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2;
  WinHttpSetOption(s.h, WINHTTP_OPTION_SECURE_PROTOCOLS, &tls, sizeof tls);
  if (!(k.h = WinHttpConnect(s.h, host, c.nPort, 0))) return false;
  if (!(r.h = WinHttpOpenRequest(k.h, L"GET", path, nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_REFRESH | (c.nScheme == INTERNET_SCHEME_HTTPS ? WINHTTP_FLAG_SECURE : 0)))) return false;
  if (!WinHttpSendRequest(r.h, WINHTTP_NO_ADDITIONAL_HEADERS, 0, WINHTTP_NO_REQUEST_DATA, 0, 0, 0) || !WinHttpReceiveResponse(r.h, nullptr)) return false;
  DWORD code = 0, n = sizeof code;
  WinHttpQueryHeaders(r.h, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &code, &n, WINHTTP_NO_HEADER_INDEX);
  if (code != 200) return false;
  std::vector<char> b(1 << 17);
  for (DWORD m = 0; WinHttpReadData(r.h, b.data(), (DWORD)b.size(), &m);) {
    if (!m) return out.close(), out.good();
    out.write(b.data(), m), got += m;
    if (stop || got > limit || !out) return false;
  }
  return false;
}
std::string sha256(const fs::path &file) {
  std::ifstream f(file, std::ios::binary);
  BCRYPT_ALG_HANDLE a = nullptr;
  BCRYPT_HASH_HANDLE h = nullptr;
  if (!f || BCryptOpenAlgorithmProvider(&a, BCRYPT_SHA256_ALGORITHM, nullptr, 0)) return "";
  BCryptCreateHash(a, &h, nullptr, 0, nullptr, 0, 0);
  std::vector<char> b(1 << 20);
  while (f.read(b.data(), (std::streamsize)b.size()), f.gcount() > 0) BCryptHashData(h, (PUCHAR)b.data(), (ULONG)f.gcount(), 0);
  unsigned char d[32] = {};
  const bool ok = !BCryptFinishHash(h, d, sizeof d, 0);
  BCryptDestroyHash(h), BCryptCloseAlgorithmProvider(a, 0);
  std::string s;
  char x[3];
  for (unsigned char v : d) snprintf(x, sizeof x, "%02x", v), s += x;
  return ok ? s : "";
}
void tidy() {
  Sleep(20000); // the installer may just have started this game
  std::error_code ec;
  if (!updater.busy() && updater.state != Updater::Ready) fs::remove(fs::temp_directory_path(ec) / "MICHI-update" / PACKAGE, ec);
}
Prepared prepare(const fs::path &) { return Prepared::Yes; }
bool replace(const fs::path &file, bool ja) {
  const std::wstring args = std::wstring(L"/SILENT /SUPPRESSMSGBOXES /NORESTART /MICHIUPDATE=1 /LANG=") + (ja ? L"ja" : L"en");
  return (INT_PTR)ShellExecuteW(nullptr, L"open", file.c_str(), args.c_str(), nullptr, SW_SHOWNORMAL) > 32;
}
} // namespace sys
