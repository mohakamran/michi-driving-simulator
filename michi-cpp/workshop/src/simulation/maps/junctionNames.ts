import type { MapDef } from './types';

/** 交差点名: the names on the plates beside the traffic lights. */
const NAMES: Record<string, string> = {
  'jp-school-01': 'X=教習所中央|Kyoshujo-chuo,Y=校舎前|Kosha-mae,S1=南門西|Minamimon-nishi,Wm=西門|Nishimon,Em=東門|Higashimon,TNW=川西北|Kawanishi-kita,TN=北町|Kitamachi,TN2=北町東|Kitamachi-higashi,TNE=山手北|Yamate-kita,TW=川西|Kawanishi,TE1=桜小路|Sakura-koji,TE2=東門前|Higashimon-mae,TE3=柳小路|Yanagi-koji,TF1=山手一丁目|Yamate 1,TF2=山手|Yamate,TF3=山手二丁目|Yamate 2,TSW=川西南|Kawanishi-minami,TS2=南町東|Minamimachi-higashi,TSE=山手南|Yamate-minami,TUW=丘の上西|Okanoue-nishi,TU=丘の上|Okanoue,TU2=丘の上東|Okanoue-higashi,TUE=展望台前|Tembodai-mae',
  'jp-urban-01': 'C=桜ヶ丘中央|Sakuragaoka-chuo,EM=小学校前|Shogakko-mae,WM=楓町|Kaedecho,N=日の出町北|Hinodecho-kita,S=日の出町南|Hinodecho-minami,W=西桜ヶ丘|Nishi-Sakuragaoka,E=東桜ヶ丘|Higashi-Sakuragaoka,NWm=楓町北|Kaedecho-kita,SWm=楓町南|Kaedecho-minami,SEm=紅葉町南|Momijicho-minami,Nq=坂下|Sakashita,Sq=瑞穂町|Mizuhocho,NW=北通り西|Kitadori-nishi,NE=北通り東|Kitadori-higashi,SW=南通り西|Minamidori-nishi,SE=南通り東|Minamidori-higashi,TsN=椿町北|Tsubakicho-kita,TsC=椿町|Tsubakicho,TsS=椿町南|Tsubakicho-minami,ONW=山手西|Yamate-nishi,ONw=山手|Yamate,N2W=見晴西|Miharashi-nishi,N2Q=見晴台|Miharashidai,ONE=山手東|Yamate-higashi,NWW=川西北|Kawanishi-kita,WW=川西|Kawanishi,SWW=川西南|Kawanishi-minami,NEE=川東北|Kawahigashi-kita,EE=川東|Kawahigashi,SEE=川東南|Kawahigashi-minami,OSW=田園西|Den-en-nishi,OSw=田園|Den-en,OSq=瑞穂|Mizuho,OSE=田園東|Den-en-higashi',
  'jp-country-01': 'B=本村|Honmura,W=川西|Kawanishi,A=橋詰|Hashizume,C=果樹園前|Kajuen-mae,EE=鮎川東|Ayukawa-higashi,NB=北集落|Kita-shuraku,NE=北野|Kitano,NEE=北野東|Kitano-higashi,SB=南集落|Minami-shuraku,SE=南野|Minamino,NW=西野|Nishino,MA=谷川|Tanigawa,ME=峠口|Togeguchi',
  'jp-oldtown-01': 'NW=北川端|Kita-kawabata,NA=土手北|Dote-kita,NC=北町|Kitamachi,NE=北町東|Kitamachi-higashi,A1=土手町|Dotemachi,A3=中間駅前|Nakama Sta.,A4=職人町|Shokuninmachi,A5=東町|Higashimachi,B3=本町|Honmachi,C3=裏町|Uramachi,C4=職人町南|Shokuninmachi-minami,W=遠賀橋西|Ongabashi-nishi,D1=遠賀橋東|Ongabashi-higashi,E=東町南|Higashimachi-minami,SW=川西南|Kawanishi-minami,S1=南町西|Minamimachi-nishi,S3=南町|Minamimachi,SE=南町東|Minamimachi-higashi',
};
const CITY = [['浜', 'Hama'], ['川端', 'Kawabata'], ['中央', 'Chuo'], ['銀杏', 'Icho'], ['海岸', 'Kaigan'], ['向島', 'Mukojima'], ['湾岸', 'Wangan']];
const CITY_ROWS = [['北', 'kita'], ['本町', 'Honcho'], ['港通り', 'Minatodori'], ['駅前', 'Ekimae'], ['南', 'minami'], ['運河', 'Unga']];

/** The Japanese and the English name of every junction with traffic lights. */
export function junctionNames(map: MapDef): Map<string, [string, string]> {
  const out = new Map<string, [string, string]>();
  if (map.style === 'city') {
    for (const i of map.intersections) {
      const [c, r] = [CITY[Number(i.id[1])], CITY_ROWS[Number(i.id[2])]];
      if (c && r) out.set(i.id, [c[0] + r[0], `${c[1]}-${r[1].toLowerCase()}`]);
    }
    return out;
  }
  for (const n of (NAMES[map.id] ?? '').split(',').filter(Boolean)) {
    const [id, name] = n.split('=');
    out.set(id, name.split('|') as [string, string]);
  }
  return out;
}
