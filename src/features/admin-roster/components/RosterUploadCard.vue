<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">导入名单</div>
      <div class="card-s">
        支持 xlsx / csv，单文件不超过 5 MiB、2000 行；上传后立即导入，无需再确认
      </div>
    </div>
    <div class="card-b">
      <ErrorState
        v-if="uploadError"
        :title="uploadErrorTitle"
        :message="uploadError"
        :data-error-code="uploadErrorCode"
        @retry="submit"
      />
      <ErrorState
        v-if="templateError"
        title="模板下载失败"
        :message="templateError"
        :data-error-code="templateErrorCode"
        @retry="download"
      />

      <div class="row">
        <label class="fld">
          <span>名单类型</span>
          <select v-model="kind" data-testid="roster-kind" :disabled="busy">
            <option value="ADMIN">行政班名单</option>
            <option value="ELECTIVE">选课班名单</option>
          </select>
        </label>

        <label class="fld">
          <span>名单来源</span>
          <select v-model="source" data-testid="roster-source" :disabled="busy">
            <option value="TEMPLATE">平台模板</option>
            <option value="JWC">教务处名单</option>
          </select>
        </label>

        <label class="fld grow">
          <span>名单文件</span>
          <input
            ref="fileInput"
            type="file"
            :accept="ROSTER_ACCEPT"
            data-testid="roster-file"
            :disabled="busy"
            @change="onPick"
          />
          <em v-if="fileHint" class="tips">{{ fileHint }}</em>
          <em v-if="fileError" class="err">{{ fileError }}</em>
        </label>

        <div class="acts">
          <AppButton size="sm" :disabled="busy" data-testid="download-template" @click="download">
            下载模板
          </AppButton>
          <AppButton
            size="sm"
            variant="primary"
            :disabled="busy || !file"
            data-testid="upload-roster"
            @click="submit"
          >
            {{ busy ? "导入中…" : "导入名单" }}
          </AppButton>
        </div>
      </div>

      <p class="tips">{{ sourceHint }}</p>
      <p class="tips">同一份文件重复导入不会重复写学生；名单里没有出现的同学不会被移除。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 名单导入卡（上传即导入）。
 *
 * 前端只做大小与扩展名早校验；行数/表头/重复学号由后端整份校验（422 含文件名+行号）。
 * source=JWC 由后端解析器决定是否支持；本轮未实现时后端返回 422，卡片原样展示 detail。
 */
import { computed, ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import {
  downloadRosterTemplate,
  uploadRoster,
  type RosterImport,
  type RosterKind,
  type RosterSource,
} from "../api"
import { checkRosterFile, formatFileSize, ROSTER_ACCEPT } from "@/shared/utils/rosterFile"
import { problemMessage, type Problem } from "@/shared/api/problem"

const emit = defineEmits<{
  imported: [item: RosterImport]
  failed: []
  forbidden: []
  templateDownloaded: []
}>()

const kind = ref<RosterKind>("ADMIN")
const source = ref<RosterSource>("TEMPLATE")
const file = ref<File | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const fileError = ref("")
const fileHint = ref("")
const busy = ref(false)
const uploadError = ref("")
const uploadErrorCode = ref("")
const uploadErrorTitle = ref("导入失败")
const templateError = ref("")
const templateErrorCode = ref("")

const sourceHint = computed(() =>
  source.value === "JWC"
    ? "教务处「班级名册」导出文件；后端暂不支持时会在上方显示具体原因。"
    : "平台模板：学号、姓名、学院、专业、班级；学号列建议设为文本格式。",
)

const errorTitle = (problem: Problem): string => {
  if (problem.code === "CSRF_FAILED") return "安全校验失败"
  switch (problem.status) {
    case 400:
      return "文件无法解析"
    case 403:
      return "没有权限"
    case 413:
      return "文件超过 5 MiB"
    case 415:
      return "文件格式不支持"
    case 422:
      return "名单内容有误"
    default:
      return "导入失败"
  }
}

const onPick = (event: Event): void => {
  const picked = (event.target as HTMLInputElement).files?.[0] ?? null
  fileError.value = ""
  fileHint.value = ""
  file.value = null
  if (!picked) return
  const check = checkRosterFile(picked)
  if (!check.ok) {
    fileError.value = check.error
    return
  }
  file.value = picked
  fileHint.value = picked.name + " · " + formatFileSize(picked.size)
}

const submit = async (): Promise<void> => {
  if (busy.value || !file.value) return
  uploadError.value = ""
  uploadErrorCode.value = ""
  busy.value = true
  const result = await uploadRoster(kind.value, source.value, file.value)
  busy.value = false
  if (result.problem) {
    if (result.problem.status === 403 && result.problem.code !== "CSRF_FAILED") {
      emit("forbidden")
      return
    }
    uploadErrorTitle.value = errorTitle(result.problem)
    uploadErrorCode.value = result.problem.code
    uploadError.value = problemMessage(result.problem)
    emit("failed")
    return
  }
  if (result.data) {
    emit("imported", result.data)
    // 清空选择，避免重复点导入同一个文件
    file.value = null
    fileHint.value = ""
    if (fileInput.value) fileInput.value.value = ""
  }
}

const download = async (): Promise<void> => {
  templateError.value = ""
  templateErrorCode.value = ""
  const result = await downloadRosterTemplate(kind.value)
  if (result.problem) {
    templateErrorCode.value = result.problem.code
    templateError.value = problemMessage(result.problem)
    return
  }
  emit("templateDownloaded")
}
</script>

<style scoped>
.card-b {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 160px;
}
.fld.grow {
  flex: 1;
  min-width: 240px;
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
input[type="file"] {
  font-size: 12px;
  color: var(--ink-2);
}
.acts {
  display: flex;
  gap: 8px;
}
.err {
  color: var(--bad);
  font-size: 12px;
  font-style: normal;
}
.tips {
  margin: 0;
  font-size: 12px;
  color: var(--ink-3);
}
</style>
