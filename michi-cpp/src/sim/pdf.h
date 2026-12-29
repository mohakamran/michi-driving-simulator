// Writes a small PDF (A4, in points, y goes down) without any library. Latin text in Helvetica, Japanese in the
// reader's own Gothic: neither has to be put into the file, so it is the same on the Mac and on Windows.
#pragma once
#include <cstdint>
#include <filesystem>
#include <string>
#include <vector>
namespace sim {
std::u16string utf16(const std::string &s);
struct Pdf {
  static constexpr double W = 595, H = 842;
  void page();
  static double width(const std::string &s, double size, bool bold = false);
  /** y = the line the letters stand on; align 0 left, .5 middle, 1 right. */
  void text(double x, double y, double size, const std::string &s, uint32_t rgb = 0x16203a, bool bold = false, double align = 0);
  static std::vector<std::string> wrap(const std::string &s, double size, double room, bool bold = false);
  void rect(double x, double y, double w, double h, uint32_t rgb);
  void line(const std::vector<std::pair<double, double>> &p, double width, uint32_t rgb, bool dashed = false);
  void dot(double x, double y, double r, uint32_t rgb);
  bool save(const std::filesystem::path &file, const std::string &title) const;
  size_t count() const { return pages.size(); }
private:
  void paint(uint32_t rgb, bool stroke);
  void out(const char *f, ...);
  std::vector<std::string> pages;
};
} // namespace sim
