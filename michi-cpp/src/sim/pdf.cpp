#include "pdf.h"
#include <cstdarg>
#include <cstdio>
#include <fstream>
namespace sim {
// Widths of the letters from space to ~, in thousandths of the size
static const int THIN[95] = {278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584};
static const int BOLD[95] = {278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584};

std::u16string utf16(const std::string &s) {
  std::u16string o;
  for (size_t i = 0; i < s.size();) {
    unsigned char c = (unsigned char)s[i];
    int n = c < 0x80 ? 1 : c < 0xe0 ? 2 : c < 0xf0 ? 3 : 4;
    uint32_t u = n == 1 ? c : c & (0xff >> (n + 1));
    for (int k = 1; k < n && i + (size_t)k < s.size(); k++) u = u << 6 | ((unsigned char)s[i + (size_t)k] & 63);
    i += (size_t)n;
    if (u >= 0x10000) o += (char16_t)(0xd800 + ((u - 0x10000) >> 10)), o += (char16_t)(0xdc00 + ((u - 0x10000) & 1023));
    else o += (char16_t)u;
  }
  return o;
}
/** The letter's place in WinAnsi, or 0 when it needs the Japanese typeface. */
static int latin(char16_t c) {
  if ((c >= 32 && c < 127) || (c >= 0xa0 && c <= 0xff)) return c;
  return c == 0x2019 ? 0x92 : c == 0x2018 ? 0x91 : c == 0x201c ? 0x93 : c == 0x201d ? 0x94 : c == 0x2013 ? 0x96 : c == 0x2014 ? 0x97 : c == 0x2022 ? 0x95 : c == 0x2026 ? 0x85 : 0;
}
static double wide(char16_t c, bool bold) {
  int l = latin(c);
  return !l ? 1 : l < 127 ? (bold ? BOLD : THIN)[l - 32] / 1000. : .556;
}
double Pdf::width(const std::string &s, double size, bool bold) {
  double w = 0;
  for (char16_t c : utf16(s)) w += wide(c, bold);
  return w * size;
}
void Pdf::out(const char *f, ...) {
  char b[256];
  va_list a;
  va_start(a, f), vsnprintf(b, sizeof b, f, a), va_end(a);
  pages.back() += b;
}
void Pdf::page() { pages.emplace_back(); }
void Pdf::paint(uint32_t c, bool stroke) { out("%.3f %.3f %.3f %s\n", (c >> 16 & 255) / 255., (c >> 8 & 255) / 255., (c & 255) / 255., stroke ? "RG" : "rg"); }
void Pdf::text(double x, double y, double size, const std::string &s, uint32_t rgb, bool bold, double align) {
  x -= width(s, size, bold) * align;
  auto u = utf16(s);
  paint(rgb, false);
  if (bold) paint(rgb, true), out("%.2f w\n", size * .014);
  out("BT 1 0 0 1 %.2f %.2f Tm\n", x, H - y);
  for (size_t i = 0; i < u.size();) {
    bool la = latin(u[i]) != 0;
    out("/%s %.2f Tf %d Tr <", la ? bold ? "B" : "R" : "J", size, bold && !la ? 2 : 0);
    for (; i < u.size() && (latin(u[i]) != 0) == la; i++) la ? out("%02X", latin(u[i])) : out("%04X", u[i]);
    out("> Tj\n");
  }
  out("0 Tr ET\n");
}
std::vector<std::string> Pdf::wrap(const std::string &s, double size, double room, bool bold) {
  std::vector<std::string> o;
  std::string now;
  size_t space = std::string::npos;
  for (size_t i = 0; i < s.size();) {
    unsigned char c = (unsigned char)s[i];
    size_t n = c < 0x80 ? 1 : c < 0xe0 ? 2 : c < 0xf0 ? 3 : 4;
    std::string g = s.substr(i, n);
    i += n;
    if (width(now + g, size, bold) > room && !now.empty() && g != " " && g != "。" && g != "、") {
      if (n == 1 && space != std::string::npos) { // English breaks between words, Japanese anywhere
        std::string rest = now.substr(space + 1);
        o.push_back(now.substr(0, space)), now = rest;
      } else o.push_back(now), now.clear();
      space = std::string::npos;
    }
    if (g == " ") space = now.size();
    if (n > 1) space = std::string::npos;
    now += g;
  }
  if (!now.empty()) o.push_back(now);
  return o;
}
void Pdf::rect(double x, double y, double w, double h, uint32_t c) { paint(c, false), out("%.2f %.2f %.2f %.2f re f\n", x, H - y - h, w, h); }
void Pdf::line(const std::vector<std::pair<double, double>> &p, double w, uint32_t c, bool dashed) {
  if (p.size() < 2) return;
  paint(c, true), out("%.2f w 1 J 1 j %s\n", w, dashed ? "[3 3] 0 d" : "[] 0 d");
  for (size_t i = 0; i < p.size(); i++) out("%.2f %.2f %s\n", p[i].first, H - p[i].second, i ? "l" : "m");
  out("S [] 0 d\n");
}
void Pdf::dot(double x, double y, double r, uint32_t c) { paint(0xffffff, true), line({{x, y}, {x, y}}, r * 2 + 2, 0xffffff), line({{x, y}, {x, y}}, r * 2, c); }
bool Pdf::save(const std::filesystem::path &file, const std::string &title) const {
  std::string o = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  std::vector<size_t> at;
  auto obj = [&](const std::string &s) { at.push_back(o.size()), o += std::to_string(at.size()) + " 0 obj\n" + s + "\nendobj\n"; };
  std::string kids, t = "FEFF";
  for (size_t i = 0; i < pages.size(); i++) kids += std::to_string(9 + i * 2) + " 0 R ";
  char b[8];
  for (char16_t c : utf16(title)) snprintf(b, sizeof b, "%04X", c), t += b;
  obj("<< /Type /Catalog /Pages 2 0 R >>");
  obj("<< /Type /Pages /Count " + std::to_string(pages.size()) + " /Kids [" + kids + "] >>");
  obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  obj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  obj("<< /Type /Font /Subtype /Type0 /BaseFont /HeiseiKakuGo-W5 /Encoding /UniJIS-UCS2-H /DescendantFonts [6 0 R] >>");
  obj("<< /Type /Font /Subtype /CIDFontType0 /BaseFont /HeiseiKakuGo-W5 /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 2 >> /FontDescriptor 7 0 R /DW 1000 >>");
  obj("<< /Type /FontDescriptor /FontName /HeiseiKakuGo-W5 /Flags 4 /FontBBox [-92 -250 1010 922] /ItalicAngle 0 /Ascent 752 /Descent -221 /CapHeight 737 /StemV 114 >>");
  obj("<< /Title <" + t + "> /Creator (MICHI) >>");
  for (size_t i = 0; i < pages.size(); i++) {
    obj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R /J 5 0 R >> >> /Contents " + std::to_string(10 + i * 2) + " 0 R >>");
    obj("<< /Length " + std::to_string(pages[i].size()) + " >>\nstream\n" + pages[i] + "endstream");
  }
  size_t x = o.size();
  o += "xref\n0 " + std::to_string(at.size() + 1) + "\n0000000000 65535 f \n";
  for (size_t a : at) {
    char l[24];
    snprintf(l, sizeof l, "%010zu 00000 n \n", a), o += l;
  }
  o += "trailer\n<< /Size " + std::to_string(at.size() + 1) + " /Root 1 0 R /Info 8 0 R >>\nstartxref\n" + std::to_string(x) + "\n%%EOF\n";
  std::ofstream f(file, std::ios::binary);
  f << o, f.close();
  return !f.fail();
}
} // namespace sim
