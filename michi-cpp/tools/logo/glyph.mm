#import <CoreText/CoreText.h>
#import <Foundation/Foundation.h>
#include <cstdio>
static double ox;
static void ap(void *, const CGPathElement *e) {
  static const int N[] = {1, 1, 2, 3, 0}; static const char *K = "MLQCZ";
  printf("%s[\"%c\"", ox < 0 ? "" : ",", K[e->type]); ox = 0;
  extern double DX; for (int i = 0; i < N[e->type]; i++) printf(",%.2f,%.2f", e->points[i].x + DX, e->points[i].y); printf("]");
}
double DX = 0;
static void run(const char *id, NSString *s, CTFontRef f, double track) {
  printf("export const %s=[", id); DX = 0;
  for (NSUInteger i = 0; i < s.length; i++) { unichar c = [s characterAtIndex:i]; CGGlyph g; CTFontGetGlyphsForCharacters(f, &c, &g, 1); CGPathRef p = CTFontCreatePathForGlyph(f, g, nullptr); ox = -1; printf("["); CGPathApply(p, nullptr, ap); printf("],"); CGSize a; CTFontGetAdvancesForGlyphs(f, kCTFontOrientationHorizontal, &g, &a, 1); DX += a.width + track; }
  printf("];\nexport const %sW=%.2f;\n", id, DX);
}
int main() { CTFontRef a = CTFontCreateWithName(CFSTR("AvenirNextCondensed-HeavyItalic"), 100, nullptr), j = CTFontCreateWithName(CFSTR("HiraginoSans-W8"), 100, nullptr);
  run("michi", @"MICHI", a, 3); run("dou", @"道", j, 0); }
