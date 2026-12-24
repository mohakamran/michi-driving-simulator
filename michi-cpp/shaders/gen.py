"""Writes the Filament material files: one surface description, several blending kinds."""
import os,sys
out=sys.argv[1]
os.makedirs(out,exist_ok=True)
PARAMS='''
  { type : float4, name : baseColor }, { type : sampler2d, name : baseMap }, { type : sampler2d, name : normalMap },
  { type : sampler2d, name : ormMap }, { type : sampler2d, name : emissiveMap },
  { type : float4, name : uvA }, { type : float4, name : uvB }, { type : float4, name : emissive },
  { type : float4, name : surf }, { type : float4, name : flags }, { type : float4, name : env }, { type : float4, name : emi }'''
# surf: roughness, metalness, normalScale, clearcoat · flags: orm?, normal?, emissive map?, wind · env: wetness, snow, time, clearcoatRoughness
VERT='''
vertex {
  void materialVertex(inout MaterialVertexInputs material) {
    vec2 uv = material.uv0;
    vec4 a = materialParams.uvA; vec4 b = materialParams.uvB;
    material.uv0 = vec2(a.x * uv.x + a.y * uv.y + a.z, b.x * uv.x + b.y * uv.y + b.z);
    float w = materialParams.flags.w;
    if (w > 0.0) {
      vec3 p = material.worldPosition.xyz + getUserWorldOffset();
      float t = materialParams.env.z;
      float k = clamp((p.y - 0.6) * 0.3, 0.0, 1.0) * w;
      material.worldPosition.xyz += vec3(sin(t * 1.3 + p.x * 0.35 + p.z * 0.27) + 0.35 * sin(t * 4.1 + p.x * 2.3 + p.y * 3.1), 0.22 * sin(t * 3.7 + p.z * 2.9), cos(t * 1.1 + p.z * 0.33) * 0.7) * 0.035 * k;
    }
  }
}
'''.replace(' + getUserWorldOffset()','')
def frag(cc,masked,unlit=False):
    s='''
fragment {
  void material(inout MaterialInputs material) {
    vec2 uv = getUV0();
    vec4 base = texture(materialParams_baseMap, uv) * materialParams.baseColor * vec4(getColor().rgb, 1.0);
'''
    if not unlit:
        s+='''    if (materialParams.flags.y > 0.0) {
      vec3 n = texture(materialParams_normalMap, uv).xyz * 2.0 - 1.0;
      n.xy *= materialParams.surf.z; material.normal = normalize(n);
    }
'''
    s+='''    prepareMaterial(material);
'''
    if masked:
        # Leaves keep their fullness far away.
        s+='''    { vec2 d = fwidth(uv) * vec2(textureSize(materialParams_baseMap, 0)); float lod = max(0.0, 0.5 * log2(max(dot(d, d) * 0.5, 1e-6))); base.a *= 1.0 + lod * 0.22; }
'''
    if unlit:
        s+='''    material.baseColor = vec4(base.rgb, base.a);
  }
}
'''
        return s
    s+='''    vec3 orm = vec3(1.0);
    if (materialParams.flags.x > 0.0) orm = texture(materialParams_ormMap, uv).rgb;
    float rough = materialParams.surf.x * orm.g;
    float wet = materialParams.env.x;
    vec3 gn = getWorldGeometricNormalVector();
    float up = clamp(gn.y, 0.0, 1.0);
    rough = mix(rough, rough * 0.55, wet * up);
    base.rgb *= 1.0 - 0.25 * wet * up;
    float snow = materialParams.env.y * smoothstep(0.55, 0.85, gn.y);
    base.rgb = mix(base.rgb, vec3(0.86, 0.89, 0.93) * BLENDA, snow);
    rough = mix(rough, 0.8, snow);
    material.roughness = clamp(rough, 0.045, 1.0);
    material.metallic = materialParams.surf.y * orm.b * (1.0 - snow);
    material.baseColor = base;
    vec3 e = materialParams.emissive.rgb;
    if (materialParams.flags.z > 0.0) e *= texture(materialParams_emissiveMap, uv * materialParams.emi.xy + materialParams.emi.zw).rgb;
    material.emissive = vec4(e, materialParams.emissive.w);
'''.replace('BLENDA','(base.a)' if not masked and not cc and False else '1.0')
    if cc: s+='''    material.clearCoat = materialParams.surf.w;
    material.clearCoatRoughness = materialParams.env.w;
'''
    s+='''  }
}
'''
    return s
def mat(name,blend,cc=False,masked=False,unlit=False,extra=''):
    t='material {\n  name : %s,\n  shadingModel : %s,\n  blending : %s,\n  requires : [ uv0, color ],\n  variantFilter : [ stereo%s ],\n  parameters : [%s ],\n  doubleSided : false,\n  %s\n}\n'%(name,'unlit' if unlit else 'lit',blend,'' if not unlit else '',PARAMS,extra)
    t+=VERT+frag(cc,masked,unlit)
    open(os.path.join(out,name+'.mat'),'w').write(t)
AA='specularAntiAliasing : true, specularAntiAliasingVariance : 0.15, specularAntiAliasingThreshold : 0.2,'
mat('opaque','opaque',extra=AA)
mat('paint','opaque',cc=True,extra=AA)
mat('masked','masked',masked=True,extra='maskThreshold : 0.4, alphaToCoverage : true,')
mat('fade','fade',extra='depthWrite : false,')
mat('glass','transparent',extra='depthWrite : false,')
mat('unlit','masked',unlit=True,extra='maskThreshold : 0.02,')
mat('glow','add',unlit=True,extra='depthWrite : false,')
# The ground: photographed surfaces laid out in world metres, broken up so that no repeat shows.
open(os.path.join(out,'ground.mat'),'w').write('''material {
  name : ground, shadingModel : lit, requires : [ uv0, color, tangents ], variantFilter : [ stereo, skinning ],
  parameters : [ { type : float4, name : tint }, { type : sampler2d, name : baseMap }, { type : sampler2d, name : normalMap }, { type : sampler2d, name : ormMap },
    { type : float4, name : tile }, { type : float4, name : env } ],
  specularAntiAliasing : true, specularAntiAliasingVariance : 0.2, specularAntiAliasingThreshold : 0.25
}
fragment {
  // tile: metres per repeat, normal strength, kind (0 road, 1 paving, 2 lawn, 3 bare), roughness scale. env: wetness, snow, time, -
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.17; }
  void material(inout MaterialInputs material) {
    vec3 wp = getWorldPosition() + getWorldOffset();
    vec3 gn = getWorldGeometricNormalVector();
    vec2 p = (materialParams.tile.z == 4.0 || abs(gn.y) > 0.5) ? wp.xz : (abs(gn.x) > 0.5 ? wp.zy : wp.xy);
    float kind = materialParams.tile.z;
    vec2 uv = p / materialParams.tile.x;
    vec2 uv2 = mat2(0.8, 0.6, -0.6, 0.8) * p / (materialParams.tile.x * 1.73) + 0.37;
    // Grass is all fine detail: read it a little softer, softer still far off, so that it does not twinkle.
    vec2 pq = fwidth(p); float stepq = max(pq.x, pq.y);
    float soft = kind >= 2.0 ? 0.6 + 1.6 * smoothstep(0.01, 0.10, stepq) : 0.5;
    float mixv = kind == 1.0 ? 0.0 : smoothstep(0.35, 0.65, noise(p * 0.23));
    vec3 c1 = texture(materialParams_baseMap, uv, soft).rgb, c2 = texture(materialParams_baseMap, uv2, soft).rgb;
    vec3 c = mix(c1, c2, mixv);
    vec3 o = mix(texture(materialParams_ormMap, uv, soft).rgb, texture(materialParams_ormMap, uv2, soft).rgb, mixv);
    vec3 n1 = texture(materialParams_normalMap, uv, soft).xyz * 2.0 - 1.0;
    vec3 n2 = texture(materialParams_normalMap, uv2, soft).xyz * 2.0 - 1.0;
    n2.xy = mat2(0.8, -0.6, 0.6, 0.8) * n2.xy;
    vec3 n = mix(n1, n2, mixv);
    float wet = materialParams.env.x, snow = materialParams.env.y;
    float big = fbm(p * 0.035), mid = fbm(p * 0.19 + 11.0);
    if (kind == 0.0) {
      // Grain yes, deep cracks no: a school keeps its course in good repair.
      vec3 l1 = textureLod(materialParams_baseMap, uv, 5.0).rgb, l2 = textureLod(materialParams_baseMap, uv2, 5.0).rgb, avg = mix(l1, l2, mixv);
      vec3 flatc = textureLod(materialParams_baseMap, uv, 9.0).rgb;
      float away = length(getWorldPosition() - getWorldCameraPosition());
      float grain = 1.0 - smoothstep(6.0, 45.0, away); // small stones: seen near by, and never sparkling far off
      c = flatc * mix(vec3(1.0), clamp(c / max(avg, vec3(0.01)), 0.86, 1.16), 0.35 + 0.65 * grain);
      // Speckles fade out before they get smaller than a pixel, or they twinkle as you drive.
      vec2 px = fwidth(p); float step1 = max(px.x, px.y);
      c *= 1.0 + 0.16 * (noise(p * 95.0) - 0.5) * (1.0 - smoothstep(0.20, 0.50, step1 * 95.0)) + 0.10 * (noise(p * 38.0) - 0.5) * (1.0 - smoothstep(0.20, 0.50, step1 * 38.0));
      grain *= 1.0 - smoothstep(0.004, 0.014, step1);
      n.xy *= 0.42 * smoothstep(0.55, 0.95, n.z) * grain;
      o.g = max(o.g, 0.78);
      c *= 0.86 + 0.28 * mid; c *= 0.90 + 0.2 * big;
      // Repaired strips and fine dark seams, as on any real road.
      float sv = noise(p * 0.55 + 3.0 * noise(p * 0.21)), sw = fwidth(sv);
      float seam = (1.0 - smoothstep(0.0, 0.035 + sw, abs(sv - 0.5))) * 0.035 / (0.035 + 2.0 * sw);
      c *= 1.0 - 0.18 * seam * smoothstep(0.55, 0.75, fbm(p * 0.05 + 40.0));
    } else if (kind == 2.0) {
      n.xy *= 1.0 - 0.85 * smoothstep(0.008, 0.06, stepq);
      float gl = dot(c, vec3(0.3, 0.6, 0.1));
      c = mix(c, gl * vec3(0.60, 0.90, 0.28), 0.70);
      c *= mix(vec3(0.78, 0.90, 0.74), vec3(1.18, 1.06, 0.84), big) * (0.78 + 0.45 * mid);
    } else if (kind == 4.0) {
      // Wooded hills far away: crowns of trees as light and dark tufts.
      float tree = noise(p * 0.16) * 0.5 + noise(p * 0.41 + 9.0) * 0.5;
      vec3 vc = getColor().rgb;
      float veg = smoothstep(0.0, 0.05, vc.g - max(vc.r, vc.b)), lv = dot(vc, vec3(0.3, 0.6, 0.1));
      vec3 wood = mix(vec3(0.020, 0.036, 0.014), vec3(0.085, 0.125, 0.040), smoothstep(0.2, 0.8, tree)) * (0.75 + 0.5 * fbm(p * 0.03));
      c = mix(vc * (0.75 + 0.4 * tree), wood * (0.8 + 0.6 * lv), veg);
      c = mix(c, vec3(0.13, 0.125, 0.115) * (0.7 + 0.6 * tree), veg * smoothstep(0.80, 0.62, gn.y) * 0.8);
      n = vec3((noise(p * 0.16 + 0.8) - noise(p * 0.16)) * 2.0, (noise(p * 0.16 + 5.8) - noise(p * 0.16 + 5.0)) * 2.0, 1.0); o = vec3(0.6 + 0.4 * tree, 1.0, 0.0);
    } else c *= 0.86 + 0.28 * mid;
    c *= materialParams.tint.rgb;
    float puddle = kind == 2.0 ? 0.0 : wet * smoothstep(0.56, 0.68, fbm(p * 0.16 + 5.0));
    float rough = clamp(o.g * materialParams.tile.w, 0.2, 1.0);
    c *= mix(1.0, kind == 2.0 ? 0.72 : 0.36, wet);
    rough = mix(rough, kind == 2.0 ? rough * 0.8 : 0.24, wet);
    rough = mix(rough, 0.06, puddle);
    float strength = materialParams.tile.y * (1.0 - 0.95 * puddle);
    float sn = snow * (kind == 0.0 ? smoothstep(0.25, 0.7, mid + 0.35 * snow) * 0.85 : 1.0) * step(0.5, gn.y);
    c = mix(c, vec3(0.88, 0.91, 0.95) * (0.92 + 0.1 * mid), sn);
    rough = mix(rough, 0.75, sn);
    strength *= 1.0 - 0.6 * sn;
    material.normal = normalize(vec3(n.xy * strength, 1.0));
    prepareMaterial(material);
    material.baseColor.rgb = c;
    material.roughness = rough;
    material.metallic = 0.0;
    material.ambientOcclusion = mix(1.0, o.r, 0.8);
    material.reflectance = 0.45;
  }
}
''')
open(os.path.join(out,'water.mat'),'w').write('''material {
  name : water, shadingModel : lit, requires : [ uv0, color, tangents ], variantFilter : [ stereo, skinning ],
  parameters : [ { type : float4, name : env } ]
}
fragment {
  vec2 wave(vec2 p, float t) {
    vec2 g = vec2(0.0);
    float a = 0.075, f = 1.3;
    for (int i = 0; i < 6; i++) { float th = float(i) * 2.399; vec2 d = vec2(cos(th), sin(th)); float ph = dot(p, d) * f + t * (0.8 + 0.35 * float(i)); g += d * cos(ph + sin(ph * 0.5 + float(i))) * a; f *= 1.75; a *= 0.72; }
    return g;
  }
  void material(inout MaterialInputs material) {
    vec3 wp = getWorldPosition() + getWorldOffset();
    float dist = length(getWorldPosition() - getWorldCameraPosition());
    vec2 g = wave(wp.xz, materialParams.env.z) * (1.0 + materialParams.env.x) * exp(-dist * 0.012);
    material.normal = normalize(vec3(g, 1.0));
    prepareMaterial(material);
    float fres = pow(1.0 - clamp(dot(getWorldNormalVector(), getWorldViewVector()), 0.0, 1.0), 3.0);
    material.baseColor.rgb = mix(vec3(0.035, 0.075, 0.07), vec3(0.06, 0.11, 0.11), fres);
    material.roughness = 0.05 + 0.10 * smoothstep(10.0, 90.0, dist); material.metallic = 0.0; material.reflectance = 0.6;
  }
}
''')
# Blades of grass round the viewer: bent by the wind, lit through.
open(os.path.join(out,'grass.mat'),'w').write('''material {
  name : grass, shadingModel : lit, requires : [ uv0, color ], variantFilter : [ stereo, skinning ], culling : none, doubleSided : true,
  parameters : [ { type : float4, name : env }, { type : float4, name : centre } ]
}
vertex {
  void materialVertex(inout MaterialVertexInputs material) {
    vec3 p = getPosition().xyz;
    float t = materialParams.env.z;
    float k = material.uv0.y;
    vec3 w = material.worldPosition.xyz;
    material.worldPosition.xyz += vec3(sin(t * 1.7 + w.x * 0.9 + w.z * 0.6), 0.0, cos(t * 1.3 + w.z * 0.8)) * 0.05 * k * k;
    material.worldNormal = normalize(mix(material.worldNormal, vec3(0.0, 1.0, 0.0), 0.75));
  }
}
fragment {
  void material(inout MaterialInputs material) {
    prepareMaterial(material);
    float k = getUV0().y;
    vec3 c = getColor().rgb * mix(0.35, 1.15, k);
    c = mix(c, vec3(0.86, 0.9, 0.94), materialParams.env.y);
    material.baseColor.rgb = c; material.roughness = 0.75; material.metallic = 0.0; material.reflectance = 0.3;
    material.ambientOcclusion = mix(0.45, 1.0, k);
  }
}
''')
open(os.path.join(out,'ui.mat'),'w').write('''material {
  name : ui, flipUV : false, shadingModel : unlit, requires : [ uv0, color ], parameters : [ { type : sampler2d, name : albedo } ],
  culling : none, depthCulling : false, depthWrite : false, blending : transparent, variantFilter : [ stereo, skinning, shadowReceiver, vsm, fog ],
  vertexDomain : device
}
vertex {
  void materialVertex(inout MaterialVertexInputs material) { }
}
fragment {
  void material(inout MaterialInputs material) {
    prepareMaterial(material);
    vec4 a = texture(materialParams_albedo, getUV0());
    vec4 c = getColor() * a;
    // The menu is drawn after the camera's tone curve: colours arrive on the screen as chosen.
    c.rgb *= c.a;
    material.baseColor = c;
  }
}
''')
# Rain and snow: streaks in a box that follows the viewer.
open(os.path.join(out,'fall.mat'),'w').write('''material {
  name : fall, flipUV : false, shadingModel : unlit, requires : [ uv0, color ], parameters : [ { type : float4, name : env }, { type : float4, name : centre }, { type : float4, name : tint } ],
  culling : none, depthWrite : false, blending : transparent, variantFilter : [ stereo, skinning, shadowReceiver, vsm ]
}
vertex {
  void materialVertex(inout MaterialVertexInputs material) {
    // position = start in the box; uv = corner; colour = random
    vec3 p = getPosition().xyz; vec2 q = material.uv0; vec4 r = material.color;
    float t = materialParams.env.z, snow = materialParams.env.y;
    vec3 box = vec3(36.0, 16.0, 36.0);
    vec3 v = mix(vec3(0.8, -15.0 - 5.0 * r.x, 0.4), vec3(0.5 * sin(t * 0.7 + r.y * 40.0), -1.1 - r.x, 0.5 * cos(t * 0.9 + r.z * 40.0)), snow);
    vec3 c = materialParams.centre.xyz;
    vec3 w = p + (snow > 0.5 ? vec3(0.4 * sin(t + r.y * 40.0), -(1.1 + r.x) * t, 0.4 * cos(t * 0.8 + r.z * 40.0)) : v * t);
    w = mod(w - c + 0.5 * box, box) - 0.5 * box; // relative to the camera
    vec3 cam = vec3(0.0);
    vec3 view = normalize(w);
    vec3 along = snow > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(v);
    vec3 side = normalize(cross(along, view));
    float len = snow > 0.5 ? 0.022 + 0.018 * r.w : 0.5, wid = snow > 0.5 ? 0.022 + 0.018 * r.w : 0.0075;
    if (snow > 0.5) along = normalize(cross(view, side));
    w += side * q.x * wid + along * q.y * len;
    material.worldPosition = vec4(w, 1.0); // the camera is the origin here
  }
}
fragment {
  void material(inout MaterialInputs material) {
    prepareMaterial(material);
    vec2 q = getUV0();
    float a = materialParams.env.y > 0.5 ? smoothstep(1.0, 0.3, length(q)) : (1.0 - abs(q.x)) * (1.0 - q.y * q.y);
    vec4 t = materialParams.tint;
    a = max(a, 0.0) * smoothstep(1.6, 5.0, length(getWorldPosition())); // none inside the car
    material.baseColor = vec4(t.rgb, 1.0) * a * t.a;
  }
}
''')
