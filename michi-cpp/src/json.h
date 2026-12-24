// A small JSON reader: enough for the files written by tools/export.mjs and the saved options.
#pragma once
#include <cstdlib>
#include <cstring>
#include <map>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

struct Json {
  enum Kind { Null, Bool, Num, Str, Arr, Obj } kind = Null;
  double n = 0;
  std::string s;
  std::vector<Json> a;
  std::vector<std::pair<std::string, Json>> o;

  const Json &operator[](const char *k) const {
    static const Json none;
    for (auto &p : o)
      if (p.first == k) return p.second;
    return none;
  }
  const Json &operator[](size_t i) const {
    static const Json none;
    return i < a.size() ? a[i] : none;
  }
  const Json &operator[](int i) const { return (*this)[(size_t)i]; }
  bool has(const char *k) const { return (*this)[k].kind != Null; }
  explicit operator bool() const { return kind != Null && !(kind == Bool && n == 0); }
  double num(double d = 0) const { return kind == Num || kind == Bool ? n : d; }
  float f(double d = 0) const { return (float)num(d); }
  int i(int d = 0) const { return kind == Num || kind == Bool ? (int)n : d; }
  bool b(bool d = false) const { return kind == Bool || kind == Num ? n != 0 : d; }
  const std::string &str() const { return s; }
  size_t size() const { return kind == Obj ? o.size() : a.size(); }

  static Json parse(const char *p, size_t len) {
    P q{p, p + len};
    return q.value();
  }

private:
  struct P {
    const char *p, *e;
    void ws() { while (p < e && (*p == ' ' || *p == '\n' || *p == '\t' || *p == '\r')) p++; }
    Json value() {
      ws();
      Json j;
      if (p >= e) return j;
      if (*p == '{') {
        j.kind = Obj;
        p++;
        ws();
        while (p < e && *p != '}') {
          ws();
          std::string k = string();
          ws();
          p++; // :
          j.o.emplace_back(std::move(k), value());
          ws();
          if (*p == ',') p++;
          ws();
        }
        p++;
      } else if (*p == '[') {
        j.kind = Arr;
        p++;
        ws();
        while (p < e && *p != ']') {
          j.a.push_back(value());
          ws();
          if (*p == ',') p++;
          ws();
        }
        p++;
      } else if (*p == '"') {
        j.kind = Str;
        j.s = string();
      } else if (*p == 't') { j.kind = Bool; j.n = 1; p += 4; }
      else if (*p == 'f') { j.kind = Bool; p += 5; }
      else if (*p == 'n') { p += 4; }
      else {
        char *end;
        j.kind = Num;
        j.n = strtod(p, &end);
        if (end == p) throw std::runtime_error("bad JSON");
        p = end;
      }
      return j;
    }
    static void utf8(std::string &s, unsigned c) {
      if (c < 0x80) s += (char)c;
      else if (c < 0x800) { s += (char)(0xC0 | c >> 6); s += (char)(0x80 | (c & 63)); }
      else if (c < 0x10000) { s += (char)(0xE0 | c >> 12); s += (char)(0x80 | (c >> 6 & 63)); s += (char)(0x80 | (c & 63)); }
      else { s += (char)(0xF0 | c >> 18); s += (char)(0x80 | (c >> 12 & 63)); s += (char)(0x80 | (c >> 6 & 63)); s += (char)(0x80 | (c & 63)); }
    }
    std::string string() {
      std::string s;
      p++;
      while (p < e && *p != '"') {
        if (*p != '\\') { s += *p++; continue; }
        p++;
        switch (*p) {
          case 'n': s += '\n'; break;
          case 't': s += '\t'; break;
          case 'r': case 'b': case 'f': break;
          case 'u': {
            unsigned c = (unsigned)strtoul(std::string(p + 1, 4).c_str(), nullptr, 16);
            p += 4;
            if (c >= 0xD800 && c < 0xDC00 && p[1] == '\\') {
              unsigned d = (unsigned)strtoul(std::string(p + 3, 4).c_str(), nullptr, 16);
              c = 0x10000 + ((c - 0xD800) << 10) + (d - 0xDC00);
              p += 6;
            }
            utf8(s, c);
            break;
          }
          default: s += *p;
        }
        p++;
      }
      p++;
      return s;
    }
  };
};
