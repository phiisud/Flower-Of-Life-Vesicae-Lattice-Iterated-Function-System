#version 300 es
precision highp float;

uniform vec2 u_resolution;
uniform mat4 u_invViewProj;
uniform vec3 u_camPos;
uniform sampler2D u_dataTex;
uniform int u_groupCount;
uniform float u_density;
uniform float u_softness;
uniform float u_stepSize;
uniform float u_rMul;
uniform float u_aMul;
uniform float u_hMul;
uniform int u_showBody;
uniform int u_showSeams;
uniform int u_showCore;
uniform int u_renderMode;

out vec4 fragColor;

const int GROUP_SIZE = 6;
const int MAX_GROUPS = 256;

vec3 rotateByQuat(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

void readInstance(int index, out vec3 center, out vec4 quat, out float scale, out float groupId) {
  int texelIndex = index * 2;
  vec4 t0 = texelFetch(u_dataTex, ivec2(texelIndex, 0), 0);
  vec4 t1 = texelFetch(u_dataTex, ivec2(texelIndex + 1, 0), 0);
  float signedScale = t0.w;
  scale = abs(signedScale);
  groupId = t1.w;
  quat = vec4(t1.xyz, 0.0);
  float wSq = 1.0 - dot(quat.xyz, quat.xyz);
  float wSign = signedScale >= 0.0 ? 1.0 : -1.0;
  quat.w = wSign * sqrt(max(0.0, wSq));
  center = t0.xyz;
}

float vesicaMembership(vec3 p, vec3 center, vec4 quat, float scale) {
  vec4 invQ = vec4(-quat.xyz, quat.w);
  vec3 local = rotateByQuat(invQ, (p - center) / max(scale, 0.0001));

  float z = local.z;
  float h = u_hMul;
  float zNorm = z / max(h, 0.0001);
  float s = sqrt(max(0.0, 1.0 - zNorm * zNorm));
  float r = u_rMul * s;
  float a = u_aMul;

  float d1 = length(vec2(local.x - a, local.y)) - r;
  float d2 = length(vec2(local.x + a, local.y)) - r;
  float d = max(d1, d2);

  float w = u_softness;
  float m = clamp(1.0 - max(d, 0.0) / max(w, 0.0001), 0.0, 1.0);
  return m;
}

void evalGroup(vec3 p, int groupIndex, out float body, out float seams, out float core) {
  float m[GROUP_SIZE];
  for (int i = 0; i < GROUP_SIZE; i += 1) {
    vec3 center;
    vec4 quat;
    float scale;
    float groupId;
    readInstance(groupIndex * GROUP_SIZE + i, center, quat, scale, groupId);
    m[i] = vesicaMembership(p, center, quat, scale);
  }

  body = 0.0;
  for (int i = 0; i < GROUP_SIZE; i += 1) {
    body = max(body, m[i]);
  }

  seams = 0.0;
  for (int i = 0; i < GROUP_SIZE; i += 1) {
    for (int j = i + 1; j < GROUP_SIZE; j += 1) {
      seams = max(seams, m[i] * m[j]);
    }
  }

  core = 1.0;
  for (int i = 0; i < GROUP_SIZE; i += 1) {
    core *= m[i];
  }
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution;
  if (u_groupCount == 0) {
    fragColor = vec4(0.6 + 0.4 * uv.x, 0.1, 0.6 + 0.4 * uv.y, 1.0);
    return;
  }
  vec4 clipNear = vec4(uv * 2.0 - 1.0, -1.0, 1.0);
  vec4 clipFar = vec4(uv * 2.0 - 1.0, 1.0, 1.0);

  vec4 worldNear = u_invViewProj * clipNear;
  worldNear /= worldNear.w;
  vec4 worldFar = u_invViewProj * clipFar;
  worldFar /= worldFar.w;

  vec3 ro = u_camPos;
  vec3 rd = normalize(worldFar.xyz - ro);

  float t = 0.0;
  float maxDist = 30.0;
  float alpha = 0.0;
  vec3 color = vec3(0.0);

  for (int step = 0; step < 96; step += 1) {
    if (t > maxDist || alpha > 0.98) {
      break;
    }

    vec3 p = ro + rd * t;
    float bodyGlobal = 0.0;
    float seamsGlobal = 0.0;
    float coreGlobal = 0.0;

    for (int g = 0; g < MAX_GROUPS; g += 1) {
      if (g >= u_groupCount) {
        break;
      }
      float body;
      float seams;
      float core;
      evalGroup(p, g, body, seams, core);
      bodyGlobal = max(bodyGlobal, body);
      if (u_renderMode == 0) {
        seamsGlobal = max(seamsGlobal, seams);
        coreGlobal = max(coreGlobal, core);
      }
    }

    float bodyMask = float(u_showBody);
    float seamsMask = float(u_showSeams);
    float coreMask = float(u_showCore);

    vec3 bodyColor = vec3(0.2, 0.9, 1.0) * bodyMask;
    vec3 seamColor = vec3(0.9, 0.2, 1.0) * seamsMask;
    vec3 coreColor = vec3(1.0, 0.85, 0.4) * coreMask;

    float density = u_density;
    float value = bodyGlobal * bodyMask + seamsGlobal * seamsMask + coreGlobal * coreMask;
    float a = 1.0 - exp(-value * density * u_stepSize * 6.0);
    vec3 sampleColor = bodyColor * bodyGlobal + seamColor * seamsGlobal + coreColor * coreGlobal;

    color += (1.0 - alpha) * sampleColor * a;
    alpha += (1.0 - alpha) * a;

    t += u_stepSize;
  }

  color = pow(color, vec3(0.9));
  fragColor = vec4(color, alpha);
}
