<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">上传名单</div>
      <div class="card-s">
        支持 xlsx / csv，单文件不超过 5 MiB、2000 行；上传后先预览，确认后才生效
      </div>
    </div>
    <div class="card-b">
      <ErrorState
        v-if="errorText"
        :title="errorTitle"
        :message="errorText"
        :data-error-code="errorCode"
        @retry="submit"
      />

      <div class="row">
        <label class="fld">
          <span>名单类型</span>
          <select v-model="kind" data-testid="roster-kind" :disabled="busy">
            <option value="ADMIN">行政班名单</option>
            <option value="ELECTIVE">选班班名单</option>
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
            {{ busy ? "上传中…" : "上传并预览" }}
          </AppButton>
        </div>
      </div>

      <p class="tips">同一份文件只能导入一次；名单里没出现的同学不会被自动移除。</p>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 名单上传卡（W2-18 / 08 §2.4）。
 *
 * 前端只做大小与扩展名早校验（后端还会做行数/内容/重复文件校验）；
 * 上传成功返回 PREVIEWED 批次（含 diff 快照），页面拿它渲染预览。
 */
import { ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import {
  downloadRosterTemplate,
  uploadRoster,
  type RosterBatchKind,
  type RosterImport,
} from "../api"
import { checkRosterFile, formatFileSize, ROSTER_ACCEPT } from "@/shared/utils/rosterFile"
import { problemMessage } from "@/shared/api/problem"

const emit = defineEmits<{ uploaded: [batch: RosterImport]; templateDownloaded: [] }>()

const kind = ref<RosterBatchKind>("ADMIN")
const file = ref<File | null>(null)
const fileInput = ref<HTMLInputElement | null>(null)
const fileError = ref("")
const fileHint = ref("")
const busy = ref(false)
const errorText = ref("")
const errorTitle = ref("上传失败")
const errorCode = ref("")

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
  errorText.value = ""
  errorCode.value = ""
  busy.value = true
  const result = await uploadRoster(kind.value, file.value)
  busy.value = false
  if (result.problem) {
    errorTitle.value = result.problem.code === "ALREADY_EXISTS" ? "这个文件已经导入过" : "上传失败"
    errorCode.value = result.problem.code
    errorText.value = problemMessage(result.problem)
    return
  }
  if (result.data) {
    emit("uploaded", result.data)
    // 清空选择，避免重复点上传同一个文件
    file.value = null
    fileHint.value = ""
    if (fileInput.value) fileInput.value.value = ""
  }
}

const download = async (): Promise<void> => {
  errorText.value = ""
  errorCode.value = ""
  const result = await downloadRosterTemplate(kind.value)
  if (result.problem) {
    errorTitle.value = "模板下载失败"
    errorCode.value = result.problem.code
    errorText.value = problemMessage(result.problem)
    return
  }
  emit("templateDownloaded")
}
</script>

<style scoped>
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-h {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}
.card-t {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-b {
  padding: 16px;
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
