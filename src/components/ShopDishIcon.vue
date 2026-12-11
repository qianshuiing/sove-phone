<script setup lang="ts">
import type { ShopMenuItem } from '../types/models';

withDefaults(
  defineProps<{
    kind: ShopMenuItem['dishKind'];
    size?: number;
  }>(),
  {
    size: 28,
  }
);
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 36 36"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- Steamed Bun -->
    <g v-if="kind === 'bun'">
      <rect x="6" y="23" width="24" height="6" rx="2.5" fill="#E6B98A" stroke="#7A5638" stroke-width="1.5" />
      <path d="M9 23C9 15.8 13 11 18 11C23 11 27 15.8 27 23H9Z" fill="#FFF8EE" stroke="#7A5638" stroke-width="1.5" />
      <path d="M15.5 11.5L18 14L20.5 11.5" stroke="#C99A6B" stroke-width="1.3" stroke-linecap="round" />
      <path d="M13 8C13 6.5 14 6 14 5M18 7.5C18 6 19 5.5 19 4.5M23 8C23 6.5 24 6 24 5" stroke="#E0A58A" stroke-width="1.4" stroke-linecap="round" />
    </g>

    <!-- Cloud Milk Latte -->
    <g v-else-if="kind === 'latte'">
      <path d="M10 15H24L22.5 28C22.3 29.4 21.1 30.5 19.7 30.5H14.3C12.9 30.5 11.7 29.4 11.5 28L10 15Z" fill="#EBC8A4" stroke="#7A5638" stroke-width="1.5" />
      <path d="M24 17.5H26.5C28 17.5 29 18.7 29 20.2C29 21.7 28 23 26.5 23H23.5" stroke="#7A5638" stroke-width="1.5" stroke-linecap="round" />
      <path d="M9.5 15C9.5 12.2 12 10.5 14.5 11C15.5 9 18.8 9 20 11C22.5 10.5 24.5 12.2 24.5 15H9.5Z" fill="#FFFDF9" stroke="#7A5638" stroke-width="1.5" />
      <path d="M20 6L18.5 11" stroke="#E48D9A" stroke-width="1.8" stroke-linecap="round" />
    </g>

    <!-- Strawberry Cream Cake -->
    <g v-else-if="kind === 'cake'">
      <path d="M7 20L27 14V28H7V20Z" fill="#FFE7D1" stroke="#7A5638" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M7 22.5H27" stroke="#F49CAE" stroke-width="2.2" />
      <path d="M7 20L27 14C27 14 25 18 22 18C19 18 18 20.5 14 20.5C10 20.5 7 20 7 20Z" fill="#FFFDF9" stroke="#7A5638" stroke-width="1.4" />
      <circle cx="19" cy="12.5" r="3.4" fill="#F06A7E" stroke="#7A5638" stroke-width="1.3" />
      <path d="M18 9.2L19 7.5L20.5 9" stroke="#6E9E6E" stroke-width="1.3" stroke-linecap="round" />
    </g>

    <!-- Warm Ramen Bowl -->
    <g v-else-if="kind === 'ramen'">
      <path d="M6 17H30C30 24.5 24.8 29.5 18 29.5C11.2 29.5 6 24.5 6 17Z" fill="#F6D1A6" stroke="#7A5638" stroke-width="1.5" />
      <rect x="13" y="29" width="10" height="2.5" rx="1" fill="#D59B6A" stroke="#7A5638" stroke-width="1.3" />
      <ellipse cx="18" cy="17" rx="12" ry="3.5" fill="#FFE5A3" stroke="#7A5638" stroke-width="1.5" />
      <circle cx="13.5" cy="16.5" r="2.2" fill="#FFFDF9" stroke="#E88D9C" stroke-width="1.2" />
      <ellipse cx="22.5" cy="16.5" rx="2.8" ry="1.8" fill="#FFF4C2" stroke="#7A5638" stroke-width="1.1" />
      <path d="M22 7L29 14M25 6L31 12.5" stroke="#9C6B46" stroke-width="1.5" stroke-linecap="round" />
    </g>

    <!-- Starlight Bento -->
    <g v-else-if="kind === 'bento'">
      <rect x="5.5" y="10.5" width="25" height="17" rx="4" fill="#E39B6D" stroke="#7A5638" stroke-width="1.5" />
      <rect x="8" y="13" width="9.5" height="12" rx="2" fill="#FFFDF9" />
      <rect x="19" y="13" width="9" height="5.5" rx="1.8" fill="#F9B294" />
      <rect x="19" y="19.5" width="9" height="5.5" rx="1.8" fill="#A6CFA1" />
      <circle cx="12.8" cy="19" r="1.6" fill="#E96D7E" />
    </g>

    <!-- Sakura Peach Parfait -->
    <g v-else-if="kind === 'parfait'">
      <path d="M11.5 15H24.5L21 26H15L11.5 15Z" fill="#FFD9E4" stroke="#7A5638" stroke-width="1.5" stroke-linejoin="round" />
      <path d="M18 26V30.5M13.5 30.5H22.5" stroke="#7A5638" stroke-width="1.5" stroke-linecap="round" />
      <path d="M12.5 15C12.5 11.5 15 9.5 18 9.5C21 9.5 23.5 11.5 23.5 15H12.5Z" fill="#FFF9F4" stroke="#7A5638" stroke-width="1.4" />
      <circle cx="18" cy="8.5" r="2.6" fill="#F48AA1" stroke="#7A5638" stroke-width="1.2" />
    </g>

    <!-- Sizzling Steak -->
    <g v-else-if="kind === 'steak'">
      <ellipse cx="18" cy="21" rx="13" ry="8" fill="#FFFDF9" stroke="#7A5638" stroke-width="1.5" />
      <path d="M10.5 19.5C10.5 15.8 14.5 14 19.5 14.5C24.5 15 26 17.5 25.5 20.5C25 23.5 20.5 25.5 15.5 25C11.5 24.5 10.5 22 10.5 19.5Z" fill="#C9735B" stroke="#7A5638" stroke-width="1.4" />
      <path d="M14 17.5L17 22M18 17L21 21.5" stroke="#8C4838" stroke-width="1.3" stroke-linecap="round" />
      <circle cx="12.5" cy="23.5" r="2" fill="#8CC084" />
    </g>

    <!-- Fruit Aroma Tea Pot -->
    <g v-else>
      <circle cx="17" cy="21" r="8.5" fill="#FFE8EE" stroke="#7A5638" stroke-width="1.5" />
      <path d="M25.5 18.5H27.5C29 18.5 29.8 19.8 29.8 21.3C29.8 22.8 29 24 27.5 24H25.2" stroke="#7A5638" stroke-width="1.5" />
      <path d="M9.5 18.5L5.5 15.5L7.5 21" stroke="#7A5638" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M13 13C14 10.8 20 10.8 21 13" stroke="#7A5638" stroke-width="1.5" stroke-linecap="round" />
      <circle cx="17" cy="10.5" r="1.5" fill="#F28FA4" />
    </g>
  </svg>
</template>
