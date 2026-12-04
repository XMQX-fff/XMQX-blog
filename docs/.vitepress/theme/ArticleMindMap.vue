<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { agentGovernanceMindMaps } from './agent-governance-mindmaps'

const props = withDefaults(defineProps<{ page: string; label?: string }>(), {
  label: '本节思维导图',
})

const map = computed(() => agentGovernanceMindMaps[props.page])
const dialogRef = ref<HTMLDialogElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const closeRef = ref<HTMLButtonElement | null>(null)
const titleId = computed(() => `mmap-title-${props.page}`)

function openMap() {
  const dialog = dialogRef.value
  if (!dialog || dialog.open) return
  dialog.showModal()
  document.documentElement.classList.add('mmap-modal-open')
  closeRef.value?.focus()
}

function closeMap() {
  dialogRef.value?.close()
}

function handleClose() {
  document.documentElement.classList.remove('mmap-modal-open')
  triggerRef.value?.focus()
}

onBeforeUnmount(() => {
  document.documentElement.classList.remove('mmap-modal-open')
})
</script>

<template>
  <template v-if="map">
    <button
      ref="triggerRef"
      type="button"
      class="mmap-open"
      aria-haspopup="dialog"
      :aria-label="`${label}：${map.title}（全屏查看）`"
      @click="openMap"
    >
      <span class="mmap-open-icon" aria-hidden="true">
        <svg viewBox="0 0 16 16"><path d="M6 2H2v4M10 2h4v4M6 14H2v-4M10 14h4v-4" /></svg>
      </span>
      <span class="mmap-open-label">{{ label }}</span>
      <span class="mmap-open-hint">全屏查看</span>
    </button>

    <dialog
      ref="dialogRef"
      class="mmap-modal"
      :aria-labelledby="titleId"
      @close="handleClose"
    >
      <div class="mmap-modal-head">
        <div class="mmap-modal-title">
          <p class="mmap-modal-kicker">Agent Governance · 思维导图</p>
          <h2 :id="titleId">{{ map.title }}</h2>
        </div>
        <button ref="closeRef" type="button" class="mmap-close" @click="closeMap">
          <span>关闭</span>
          <kbd>Esc</kbd>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </div>
      <div class="mmap-modal-body">
        <div class="mmap-wrap">
          <div class="mmap">
            <div class="mmap-forest">
              <div
                v-for="(branch, bi) in map.branches"
                :key="bi"
                :class="['mmap-branch', `mm-b${(bi % 6) + 1}`]"
              >
                <div class="mmap-part">
                  <span v-if="branch.no" class="mmap-pno">{{ branch.no }}</span>
                  {{ branch.title }}
                </div>
                <div class="mmap-kids">
                  <div v-for="(node, ni) in branch.nodes" :key="ni" class="mmap-node">
                    <div class="mmap-box">
                      <span v-if="node.no" class="mmap-no">{{ node.no }}</span>
                      {{ node.title }}
                    </div>
                    <ul v-if="node.points.length" class="mmap-leaves">
                      <li v-for="(point, pi) in node.points" :key="pi">{{ point }}</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  </template>
</template>
