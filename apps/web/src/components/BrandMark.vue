<template>
  <img
    src="/jcc/logo.png"
    alt="金铲铲杂货铺"
    class="jcc-brand-logo"
    :style="{ width: `${size}px`, height: `${size}px` }"
  />
</template>

<script setup lang="ts">
withDefaults(defineProps<{ size?: number }>(), { size: 36 });
</script>

<style scoped>
.jcc-brand-logo {
  display: inline-block;
  flex-shrink: 0;
  object-fit: contain;
  border-radius: 10px;
}
</style>
