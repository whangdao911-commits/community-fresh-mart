<template>
  <span class="jcc-mark" :style="{ width: `${size}px`, height: `${size}px` }" aria-hidden="true">
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2" y="2" width="44" height="44" rx="10" fill="#0D3A27" stroke="#D4A137" stroke-width="2" />
      <!-- 金鏟鏟核心幾何紋章 -->
      <path
        d="M20 11H28C29.6569 11 31 12.3431 31 14V21.5C31 23.433 29.433 25 27.5 25H20.5C18.567 25 17 23.433 17 21.5V14C17 12.3431 18.3431 11 20 11Z"
        fill="#E0B24C"
      />
      <rect x="20.5" y="14.5" width="2" height="7" rx="1" fill="#0D3A27" />
      <rect x="25.5" y="14.5" width="2" height="7" rx="1" fill="#0D3A27" />
      <path d="M24 25V36.5" stroke="#E0B24C" stroke-width="3.2" stroke-linecap="round" />
      <circle cx="24" cy="37" r="2.2" fill="#FAF3E0" />
    </svg>
  </span>
</template>

<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 36 });
</script>

<style scoped>
.jcc-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.jcc-mark svg {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
