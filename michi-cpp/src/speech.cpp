#include "speech.h"
#include <cstring>

using U = std::u32string;
static U wide(const std::string &s) {
  U o;
  for (size_t i = 0; i < s.size();) {
    unsigned char c = (unsigned char)s[i];
    int n = c >= 0xf0 ? 4 : c >= 0xe0 ? 3 : c >= 0xc0 ? 2 : 1;
    char32_t v = n == 1 ? c : c & (0xff >> (n + 1));
    for (int k = 1; k < n && i + (size_t)k < s.size(); k++) v = v << 6 | ((unsigned char)s[i + (size_t)k] & 63);
    o += v, i += (size_t)n;
  }
  return o;
}
static std::string narrow(const U &s) {
  std::string o;
  for (char32_t c : s) {
    if (c < 0x80) o += (char)c;
    else if (c < 0x800) o += (char)(0xc0 | c >> 6), o += (char)(0x80 | (c & 63));
    else if (c < 0x10000) o += (char)(0xe0 | c >> 12), o += (char)(0x80 | (c >> 6 & 63)), o += (char)(0x80 | (c & 63));
    else o += (char)(0xf0 | c >> 18), o += (char)(0x80 | (c >> 12 & 63)), o += (char)(0x80 | (c >> 6 & 63)), o += (char)(0x80 | (c & 63));
  }
  return o;
}
static bool digit(char32_t c) { return c >= U'0' && c <= U'9'; }
static bool space(char32_t c) { return c == U' ' || (c >= 9 && c <= 13) || c == 0xa0 || c == 0x3000 || (c >= 0x2000 && c <= 0x200a); }
static bool letter(char32_t c) { return digit(c) || c == U'_' || (c >= U'a' && c <= U'z') || (c >= U'A' && c <= U'Z') || (c >= 0xc0 && c != 0xd7 && c != 0xf7 && !(c >= 0x2000 && c <= 0x2bff) && !(c >= 0x3000 && c <= 0x3004) && !(c >= 0x3008 && c <= 0x3020) && c != 0x30fb && !(c >= 0xff00 && c <= 0xff0f) && !(c >= 0xff1a && c <= 0xff20)); }
static bool in(char32_t c, const U &set) { return set.find(c) != U::npos; }
static size_t skip(const U &s, size_t i) { while (i < s.size() && space(s[i])) i++; return i; }
/** After each digit: blanks, then `unit` (a whole word if asked), becomes `to`. */
static U units(const U &s, const U &unit, const U &to, bool word) {
  U o;
  for (size_t i = 0; i < s.size(); i++) {
    o += s[i];
    if (!digit(s[i])) continue;
    size_t j = skip(s, i + 1);
    if (s.compare(j, unit.size(), unit) == 0 && !(word && j + unit.size() < s.size() && letter(s[j + unit.size()]))) o += to, i = j + unit.size() - 1;
  }
  return o;
}
std::string speakable(const std::string &text, bool ja) {
  U s = wide(text), o;
  if (!ja)
    for (size_t p; (p = s.find(U"止まれ")) != U::npos;) s.replace(p, 3, s.compare(p + 3, 5, U" sign") == 0 ? U"stop" : U"the stop sign");
  for (size_t i = 0; i < s.size(); i++) { // 3-5 → 3 to 5
    o += s[i];
    if (!digit(s[i])) continue;
    size_t j = skip(s, i + 1);
    if (j >= s.size() || !in(s[j], U"–-")) continue;
    j = skip(s, j + 1);
    if (j < s.size() && digit(s[j])) o += ja ? U"から" : U" to ", o += s[j], i = j;
  }
  s = units(o, U"km/h", ja ? U"キロ" : U" kilometres per hour", false);
  s = units(s, U"m", ja ? U"メートル" : U" metres", true);
  for (size_t p = 0; (p = s.find_first_of(U"（(", p)) != U::npos;) {
    size_t e = s.find_first_of(U"）)", p + 1);
    if (e == U::npos) break;
    s.erase(p, e - p + 1);
  }
  o.clear();
  for (char32_t c : s)
    if (!in(c, U"▶◀★☆✓•")) o += c;
  s.clear();
  for (size_t i = 0; i < o.size(); i++) {
    size_t j = skip(o, i);
    if (j < o.size() && in(o[j], U"—–")) s += ja ? U"、" : U", ", i = skip(o, j + 1) - 1;
    else s += o[i];
  }
  o.clear();
  for (char32_t c : s)
    if (ja || !(c >= 0x3000 && c <= 0x9fff)) o += c;
  s.clear();
  for (size_t i = 0; i < o.size(); i++) {
    size_t j = skip(o, i);
    if (j - i >= 2) s += U' ', i = j - 1;
    else s += o[i];
  }
  o.clear();
  for (size_t i = 0; i < s.size(); i++) {
    size_t j = skip(s, i);
    if (j > i && j < s.size() && in(s[j], U".,!?")) i = j;
    o += s[i];
  }
  size_t a = skip(o, 0), b = o.size();
  while (b > a && space(o[b - 1])) b--;
  return narrow(o.substr(a, b - a));
}
std::vector<std::string> sentences(const std::string &spoken, bool ja) {
  std::vector<std::string> out;
  U s = wide(spoken), l;
  auto done = [&] {
    size_t a = skip(l, 0), b = l.size();
    while (b > a && space(l[b - 1])) b--;
    if (b > a) out.push_back(narrow(l.substr(a, b - a)));
    l.clear();
  };
  for (size_t i = 0; i < s.size(); i++) {
    if (s[i] == U'\n') { done(); continue; }
    l += s[i];
    if (ja ? in(s[i], U"。！？") : in(s[i], U".!?") && i + 1 < s.size() && space(s[i + 1])) done();
  }
  done();
  return out;
}
unsigned clipOf(const std::string &p) {
  unsigned h = 2166136261u;
  for (char c : p) h = (h ^ (unsigned char)c) * 16777619u;
  return h;
}
