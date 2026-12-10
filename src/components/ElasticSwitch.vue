<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    ariaLabel?: string;
    disabled?: boolean;
    size?: 'sm' | 'md';
  }>(),
  {
    ariaLabel: '切换开关',
    disabled: false,
    size: 'md',
  }
);

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
}>();

function handleToggle() {
  if (props.disabled) return;
  emit('update:modelValue', !props.modelValue);
}
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-label="ariaLabel"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="group relative inline-flex shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-theme-accent/60 disabled:cursor-not-allowed disabled:opacity-45"
    :class="[
      size === 'sm' ? 'h-6 w-11' : 'h-7 w-12',
      modelValue ? 'bg-theme-accent' : 'bg-theme-border',
    ]"
    @click.stop="handleToggle"
  >
    <span
      class="inline-block rounded-full bg-theme-bg shadow-xs transition-[transform,width] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-active:scale-x-110"
      :class="[
        size === 'sm' ? 'h-5 w-5' : 'h-6 w-6',
        modelValue
          ? size === 'sm'
            ? 'translate-x-5'
            : 'translate-x-5'
          : 'translate-x-0',
      ]"
    />
  </button>
</template>
