<template>
  <span class="apple-brand-mark" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="jccAppleGrad" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#1d1d1f" />
          <stop offset="100%" stop-color="#3a3a3c" />
        </linearGradient>
        <linearGradient id="jccGoldBlade" x1="16" y1="11" x2="32" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#ffd56b" />
          <stop offset="100%" stop-color="#ff9f0a" />
        </linearGradient>
      </defs>
      <!-- iOS App Squircle -->
      <rect x="2" y="2" width="44" height="44" rx="11" fill="url(#jccAppleGrad)" />
      <rect x="2.5" y="2.5" width="43" height="43" rx="10.5" stroke="rgba(255,255,255,0.16)" stroke-width="1" />
      <!-- Precision Golden Spatula Glyph -->
      <path
        d="M20 11.5H28C29.6569 11.5 31 12.8431 31 14.5V21C31 23.2091 29.2091 25 27 25H21C18.7909 25 17 23.2091 17 21V14.5C17 12.8431 18.3431 11.5 20 11.5Z"
        fill="url(#jccGoldBlade)"
      />
      <rect x="20.7" y="15" width="1.9" height="6.5" rx="0.95" fill="#1d1d1f" />
      <rect x="25.4" y="15" width="1.9" height="6.5" rx="0.95" fill="#1d1d1f" />
      <path d="M24 25V36" stroke="url(#jccGoldBlade)" stroke-width="3" stroke-linecap="round" />
      <circle cx="24" cy="36.5" r="2" fill="#ffffff" />
    </svg>
  </span>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 36 });
</script>

<style scoped>
.apple-brand-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.14));
}

.apple-brand-mark svg {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
