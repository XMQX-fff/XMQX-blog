<script setup lang="ts">
import { computed } from 'vue'
import { agentGovernanceMindMaps } from './agent-governance-mindmaps'

const props = withDefaults(defineProps<{ page: string; label?: string }>(), {
  label: '本节思维导图',
})

const map = computed(() => agentGovernanceMindMaps[props.page])
</script>

<template>
  <details v-if="map" class="mmap-fold">
    <summary class="mmap-toggle" :aria-label="`${label}：${map.title}`">
      <span class="mmap-toggle-icon" aria-hidden="true"></span>
      <span class="mmap-toggle-label">{{ label }}</span>
      <span class="mmap-toggle-state mmap-when-closed">展开</span>
      <span class="mmap-toggle-state mmap-when-open">收起</span>
    </summary>
    <div class="mmap-fold-body">
      <p class="mmap-hint">{{ map.title }} · 图比正文宽，可以左右拖动看全貌。</p>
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
  </details>
</template>
