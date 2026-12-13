<template>
  <div class="uploader-wrap">
    <div v-if="label" class="uploader-label">
      <span>{{ label }}</span>
      <small v-if="hint" class="uploader-hint">{{ hint }}</small>
    </div>

    <!-- 單圖上傳模式 -->
    <div v-if="!multiple" class="single-box">
      <div class="preview-frame" :class="{ banner: aspect === 'banner' }">
        <img v-if="singleUrl" :src="singleUrl" alt="預覽圖" class="preview-img" />
        <div v-else class="preview-empty">尚未上傳圖片</div>
        <div v-if="uploading" class="upload-mask">
          <van-loading size="22px" color="#ffffff" vertical>上傳中...</van-loading>
        </div>
      </div>
      <div class="single-ops">
        <label class="pick-btn" :class="{ disabled: uploading }">
          <van-icon name="photograph" size="15" />
          <span>{{ singleUrl ? '更換本地圖片' : '選擇本地圖片上傳' }}</span>
          <input
            type="file"
            accept="image/*"
            class="hidden-input"
            :disabled="uploading"
            @change="onSingleFileChange"
          />
        </label>
        <button
          v-if="singleUrl && clearable"
          type="button"
          class="clear-btn"
          :disabled="uploading"
          @click="emit('update:modelValue', '')"
        >
          移除
        </button>
      </div>
    </div>

    <!-- 多圖上傳模式 -->
    <div v-else class="multi-grid">
      <div v-for="(url, idx) in multiUrls" :key="`${url}-${idx}`" class="multi-item">
        <img :src="url" alt="詳情圖" class="multi-img" />
        <button
          type="button"
          class="remove-badge"
          aria-label="移除圖片"
          @click="removeAt(idx)"
        >
          ×
        </button>
      </div>
      <label v-if="multiUrls.length < maxCount" class="multi-add" :class="{ disabled: uploading }">
        <van-loading v-if="uploading" size="20px" />
        <template v-else>
          <van-icon name="plus" size="22" color="#5e6b62" />
          <span>本地上傳</span>
        </template>
        <input
          type="file"
          accept="image/*"
          multiple
          class="hidden-input"
          :disabled="uploading"
          @change="onMultiFileChange"
        />
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { showFailToast, showSuccessToast } from 'vant';
import { uploadLocalImage } from '../utils/uploadImage';

const props = withDefaults(
  defineProps<{
    modelValue: string | string[];
    label?: string;
    hint?: string;
    multiple?: boolean;
    maxCount?: number;
    aspect?: 'square' | 'banner';
    clearable?: boolean;
  }>(),
  {
    multiple: false,
    maxCount: 5,
    aspect: 'square',
    clearable: false,
  },
);

const emit = defineEmits<{
  (e: 'update:modelValue', val: string | string[]): void;
}>();

const uploading = ref(false);

const singleUrl = computed(() => (typeof props.modelValue === 'string' ? props.modelValue : ''));
const multiUrls = computed(() => (Array.isArray(props.modelValue) ? props.modelValue : []));

async function onSingleFileChange(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  uploading.value = true;
  try {
    const res = await uploadLocalImage(file, {
      maxWidth: props.aspect === 'banner' ? 1200 : 900,
      maxHeight: props.aspect === 'banner' ? 600 : 900,
      quality: 0.84,
    });
    emit('update:modelValue', res.url);
    showSuccessToast('圖片上傳成功');
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '圖片上傳失敗');
  } finally {
    uploading.value = false;
  }
}

async function onMultiFileChange(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  input.value = '';
  if (files.length === 0) return;

  const remaining = Math.max(0, props.maxCount - multiUrls.value.length);
  const batch = files.slice(0, remaining);
  if (batch.length === 0) return;

  uploading.value = true;
  try {
    const uploaded: string[] = [];
    for (const f of batch) {
      const res = await uploadLocalImage(f, { maxWidth: 900, maxHeight: 900, quality: 0.84 });
      uploaded.push(res.url);
    }
    emit('update:modelValue', [...multiUrls.value, ...uploaded]);
    showSuccessToast(`已上傳 ${uploaded.length} 張圖片`);
  } catch (err) {
    showFailToast(err instanceof Error ? err.message : '部分圖片上傳失敗');
  } finally {
    uploading.value = false;
  }
}

function removeAt(idx: number) {
  const next = multiUrls.value.filter((_, i) => i !== idx);
  emit('update:modelValue', next);
}
</script>

<style scoped>
.uploader-wrap {
  padding: 10px 16px;
}

.uploader-label {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  color: var(--jcc-ink);
  margin-bottom: 8px;
}

.uploader-hint {
  font-size: 11px;
  font-weight: 400;
  color: var(--jcc-muted);
}

.single-box {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.preview-frame {
  position: relative;
  width: 96px;
  height: 96px;
  border-radius: 10px;
  border: 1px solid var(--jcc-line);
  background: var(--jcc-canvas);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.preview-frame.banner {
  width: 180px;
  height: 76px;
}

.preview-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.preview-empty {
  font-size: 11px;
  color: var(--jcc-subtle);
}

.upload-mask {
  position: absolute;
  inset: 0;
  background: rgba(19, 78, 54, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
}

.single-ops {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pick-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 7px;
  background: var(--jcc-green);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.pick-btn.disabled {
  opacity: 0.6;
  pointer-events: none;
}

.clear-btn {
  border: 1px solid var(--jcc-line);
  background: #ffffff;
  color: var(--jcc-muted);
  font-size: 12px;
  padding: 7px 11px;
  border-radius: 7px;
  cursor: pointer;
}

.hidden-input {
  display: none;
}

.multi-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.multi-item {
  position: relative;
  width: 74px;
  height: 74px;
  border-radius: 8px;
  border: 1px solid var(--jcc-line);
  overflow: hidden;
}

.multi-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.remove-badge {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: rgba(27, 36, 30, 0.72);
  color: #ffffff;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.multi-add {
  width: 74px;
  height: 74px;
  border-radius: 8px;
  border: 1.5px dashed #c8c4b7;
  background: var(--jcc-canvas);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 11px;
  color: var(--jcc-muted);
  cursor: pointer;
}

.multi-add.disabled {
  opacity: 0.6;
  pointer-events: none;
}
</style>
