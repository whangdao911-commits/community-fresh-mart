<template>
  <span
    class="jcc-art"
    :class="{ extra: id > 11 }"
    aria-hidden="true"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      backgroundPosition: `${(id % 4) * (100 / 3)}% ${Math.floor((id % 12) / 4) * 50}%`,
    }"
  />
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    id: number;
    size?: number;
  }>(),
  { size: 48 },
);
</script>

<style scoped>
.jcc-art {
  display: inline-block;
  flex: none;
  background-image: url('/jcc/goods.webp');
  background-size: 400% 300%;
  background-repeat: no-repeat;
  mix-blend-mode: multiply;
}

.jcc-art.extra {
  background-image: url('/jcc/extras.webp');
}
</style>
