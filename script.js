"use strict";

const canvas = document.querySelector("#orb-canvas");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function startOrb() {
  if (!canvas) return;
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!gl) {
    canvas.style.background = "radial-gradient(circle at 48% 48%, #bcae83 0%, #74634f 11%, #34332c 30%, transparent 61%)";
    return;
  }

  const vertexSource = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = position * 0.5 + 0.5;
      gl_Position = vec4(position, 0.0, 1.0);
    }
  `;
  const fragmentSource = `
    precision mediump float;
    varying vec2 uv;
    uniform vec2 resolution;
    uniform float time;

    float sphere(vec3 p, float radius) { return length(p) - radius; }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    void main() {
      vec2 p = (uv - 0.5) * vec2(resolution.x / resolution.y, 1.0);
      float radius = 0.358;
      float d = dot(p, p);
      vec3 color = vec3(0.0);

      for (float i = 0.0; i < 145.0; i++) {
        vec2 cell = vec2(mod(i, 17.0), floor(i / 17.0));
        float sparkle = hash(cell);
        vec2 star = (cell / vec2(17.0, 9.0) - 0.5) * vec2(1.65, 1.0);
        star.x += sin(time * 0.14 + i) * 0.008;
        float glow = 0.0015 / (length(p - star) + 0.001);
        color += vec3(0.61, 0.63, 0.50) * glow * step(0.82, sparkle);
      }

      float outside = length(p) - radius;
      color += vec3(0.39, 0.36, 0.25) * exp(-max(outside, 0.0) * 14.0) * 0.15;

      if (d < radius * radius) {
        vec3 point = vec3(p, sqrt(radius * radius - d));
        vec3 normal = normalize(point);
        float angle = time * 0.13;
        vec3 light = normalize(vec3(cos(angle) * 0.8 - 0.4, 0.55, 0.7));
        float diffuse = max(dot(normal, light), 0.0);
        float fresnel = pow(1.0 - max(normal.z, 0.0), 2.2);
        float bands = sin(normal.y * 24.0 + normal.x * 17.0 + time * 0.24);
        float terrain = smoothstep(-0.25, 0.38, bands + sin(normal.x * 9.0 - normal.z * 13.0) * 0.4);
        vec3 night = vec3(0.12, 0.15, 0.14);
        vec3 clay = vec3(0.61, 0.40, 0.25);
        vec3 sand = vec3(0.76, 0.70, 0.51);
        vec3 base = mix(night, mix(clay, sand, terrain * 0.72), smoothstep(-0.25, 0.6, normal.y + normal.x * 0.15));
        float lightFalloff = 0.25 + 0.85 * diffuse;
        color = base * lightFalloff + vec3(0.64, 0.48, 0.29) * fresnel * 0.48;
        float glint = pow(max(dot(reflect(-light, normal), vec3(0.0, 0.0, 1.0)), 0.0), 28.0);
        color += vec3(0.98, 0.84, 0.61) * glint * 0.65;
        float edge = smoothstep(radius - 0.012, radius, length(p));
        color = mix(color, vec3(0.09, 0.09, 0.08), edge * 0.55);
      }

      float alpha = d < radius * radius ? 1.0 : clamp(length(color) * 1.8, 0.0, 0.72);
      gl_FragColor = vec4(color, alpha);
    }
  `;

  function createShader(type, source) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  const vertexShader = createShader(gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = createShader(gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertexShader || !fragmentShader) {
    canvas.style.background = "radial-gradient(circle at 48% 48%, #bcae83 0%, #74634f 11%, #34332c 30%, transparent 61%)";
    return;
  }

  const program = gl.createProgram();
  if (!program) return;
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    canvas.style.background = "radial-gradient(circle at 48% 48%, #bcae83 0%, #74634f 11%, #34332c 30%, transparent 61%)";
    return;
  }

  const buffer = gl.createBuffer();
  if (!buffer) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.useProgram(program);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const resolution = gl.getUniformLocation(program, "resolution");
  const time = gl.getUniformLocation(program, "time");
  const start = performance.now();
  let frame = 0;
  let width = 0;
  let height = 0;

  function draw(now) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const nextWidth = Math.max(1, Math.round(rect.width * dpr));
    const nextHeight = Math.max(1, Math.round(rect.height * dpr));
    if (nextWidth !== width || nextHeight !== height) {
      width = nextWidth;
      height = nextHeight;
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(resolution, width, height);
    }
    gl.uniform1f(time, (now - start) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    if (!reducedMotion.matches) frame = requestAnimationFrame(draw);
  }

  if (reducedMotion.matches) draw(start);
  else frame = requestAnimationFrame(draw);
  reducedMotion.addEventListener("change", () => {
    cancelAnimationFrame(frame);
    if (reducedMotion.matches) draw(performance.now());
    else frame = requestAnimationFrame(draw);
  });
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(frame);
    if (!document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(draw);
  });
}

startOrb();

const menuButton = document.querySelector(".menu-toggle");
const mobileNav = document.querySelector("#mobile-nav");
if (menuButton && mobileNav) {
  menuButton.addEventListener("click", () => {
    const expanded = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!expanded));
    menuButton.setAttribute("aria-label", expanded ? "Open menu" : "Close menu");
    mobileNav.hidden = expanded;
  });
  mobileNav.addEventListener("click", (event) => {
    if (event.target instanceof HTMLAnchorElement) {
      mobileNav.hidden = true;
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.setAttribute("aria-label", "Open menu");
    }
  });
}

const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const chatMessages = document.querySelector("#chat-messages");

function makeMessage(text, sender) {
  const message = document.createElement("div");
  message.className = `message ${sender}-message`;
  if (sender === "assistant") {
    const tag = document.createElement("span");
    tag.className = "message-tag";
    tag.textContent = "A DIRECTION TO EXPLORE";
    message.append(tag);
  }
  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  message.append(paragraph);
  chatMessages.append(message);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function getDemoReply(prompt) {
  const topic = prompt.toLowerCase();
  if (topic.includes("identity") || topic.includes("brand") || topic.includes("festival")) {
    return "Try treating sound as a visual material: let each stage or artist generate its own living typographic pattern. Start with one rhythm, then see how its shapes could become a flexible identity.";
  }
  if (topic.includes("portfolio") || topic.includes("idea")) {
    return "What if your portfolio changed with the time of day? Let warm, slow-moving color take over at dusk, then make the work itself the navigation. A small constraint can become the whole concept.";
  }
  if (topic.includes("3d") || topic.includes("space") || topic.includes("web")) {
    return "Give the visitor one small world to explore instead of a wall of content. A single tactile object, a little ambient sound, and details revealed on approach can make the experience feel personal.";
  }
  return "Start with the feeling you want someone to leave with, not the format. Pick one unexpected material, motion, or interaction that could create that feeling, then make a tiny prototype to test it.";
}

if (chatForm && chatInput && chatMessages) {
  chatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const prompt = chatInput.value.trim();
    if (!prompt) {
      chatInput.focus();
      return;
    }
    makeMessage(prompt, "user");
    chatInput.value = "";
    window.setTimeout(() => makeMessage(getDemoReply(prompt), "assistant"), 320);
  });
  document.querySelectorAll(".prompt-chip").forEach((button) => {
    button.addEventListener("click", () => {
      chatInput.value = button.dataset.prompt || "";
      chatForm.requestSubmit();
    });
  });
}

const year = document.querySelector("#year");
if (year) year.textContent = String(new Date().getFullYear());
