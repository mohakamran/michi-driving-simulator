#include "update.h"
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <sstream>
#include <thread>
namespace fs = std::filesystem;
Updater updater;

/** The website passes these on to the place where the newest games are kept. MICHI_UPDATE_URL: only for tests on this computer. */
static std::string from() {
  const char *e = getenv("MICHI_UPDATE_URL");
  return e && std::string(e).rfind("http://127.0.0.1:", 0) == 0 ? e : "https://michi-driving-sim.vercel.app/update/";
}
static std::string slurp(const fs::path &p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }

void Updater::init(const std::string &assets) {
  std::ifstream f(fs::path(assets) / "version.txt"); // written by tools/stamp.sh when the game is packed
  for (std::string k, v; f >> k >> v;) k == "build" ? void(mine = atoll(v.c_str())) : k == "version" ? void(mineName = v) : void();
  if (mine) std::thread(sys::tidy).detach();
}
bool Updater::read(const std::string &text) {
  build = size = 0, name = sum = "", news = {};
  std::istringstream f(text);
  for (std::string line; std::getline(f, line);) {
    while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) line.pop_back();
    const size_t i = line.find(' ');
    if (i == std::string::npos) continue;
    const std::string k = line.substr(0, i), v = line.substr(i + 1);
    if (k == "build") build = atoll(v.c_str());
    else if (k == "version") name = v.substr(0, 40);
    else if (k == "size") size = atoll(v.c_str());
    else if (k == "sha256") sum = v;
    else if (k == "en") news.en += (news.en.empty() ? "" : "\n") + v.substr(0, 300);
    else if (k == "ja") news.ja += (news.ja.empty() ? "" : "\n") + v.substr(0, 600);
  }
  return build > 0 && size > 1000000 && size < 4000000000LL && sum.size() == 64 && sum.find_first_not_of("0123456789abcdef") == std::string::npos && !name.empty();
}
void Updater::start() {
  if (busy() || state == Ready) return;
  stop = false, got = 0, state = Checking;
  std::thread([this] { work(); }).detach();
}
void Updater::work() {
  std::error_code ec;
  const fs::path dir = fs::temp_directory_path(ec) / "MICHI-update", note = dir / sys::NOTE;
  fs::create_directories(dir, ec);
  std::atomic<int64_t> few{0};
  if (!sys::fetch(from() + sys::NOTE, note, 65536, few, stop))
    return stop ? void(state = Idle) : fail("サイトにつながりませんでした。インターネット接続を確認して、もう一度お試しください。", "The website did not answer. Check your internet connection and try again.");
  if (!read(slurp(note))) return fail("更新の情報を読めませんでした。少し待ってから、もう一度お試しください。", "The answer from the website could not be read. Please try again a little later.");
  if (mine && build <= mine) return void(state = Newest);
  if (!mine) return fail("ソースコードから作ったゲームです。git pull で更新してください。", "This game was built from the source code. Update it with git pull.");
  if (auto s = fs::space(dir, ec); !ec && s.available < (uintmax_t)size * 4) return fail("空き容量が足りません。約1.5 GBあけてから、もう一度お試しください。", "There is not enough free space. Make about 1.5 GB free and try again.");
  file = dir / sys::PACKAGE;
  state = Loading;
  if (!fs::exists(file, ec) || (int64_t)fs::file_size(file, ec) != size || sys::sha256(file) != sum) { // the same one may be here already
    if (!sys::fetch(from() + sys::PACKAGE, file, size, got, stop)) {
      fs::remove(file, ec);
      return stop ? void(state = Idle) : fail("ダウンロードが途中で止まりました。もう一度お試しください。", "The download stopped before the end. Please try again.");
    }
    state = Preparing;
    if (sys::sha256(file) != sum) {
      fs::remove(file, ec);
      return fail("ダウンロードしたファイルが完全ではありません。少し待ってから、もう一度お試しください。", "The downloaded file is not complete. Please try again in a few minutes.");
    }
  }
  got = size, state = Preparing;
  const auto p = sys::prepare(file);
  if (p == sys::Prepared::Broken) return fail("新しいゲームを準備できませんでした。サイトからダウンロードしてください。", "The new game could not be prepared. Please download it from the website.");
  state = p == sys::Prepared::Yes ? Ready : ByHand;
}
bool Updater::install(bool ja) {
  if (state != Ready && state != ByHand) return false;
  if (sys::replace(file, ja)) return true;
  fail("更新を始められませんでした。サイトからダウンロードしてください。", "The update could not be started. Please download the game from the website.");
  return false;
}
