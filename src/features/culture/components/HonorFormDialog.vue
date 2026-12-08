<template>
  <AppModal
    :open="open"
    :title="honor ? '编辑荣誉' : '新增荣誉'"
    :subtitle="honor ? honor.contest_name : '荣誉墙条目（管理员 / 教师可维护）'"
    :width="620"
    @close="onClose"
  >
    <div class="honor-form">
      <label class="fld">
        <span>比赛 / 赛事名称</span>
        <input
          v-model="form.contestName"
          class="inp"
          type="text"
          maxlength="200"
          placeholder="如：2026 年 ICPC 江西省赛"
          data-testid="honor-contest-name"
        />
        <span v-if="fieldErrors.contestName" class="err-text" data-testid="honor-contest-error">
          {{ fieldErrors.contestName }}
        </span>
      </label>

      <label class="fld">
        <span>奖项级别 / 名次（可空）</span>
        <input
          v-model="form.awardLevel"
          class="inp"
          type="text"
          maxlength="100"
          placeholder="如：国家级一等奖"
          data-testid="honor-award-level"
        />
        <span v-if="fieldErrors.awardLevel" class="err-text">{{ fieldErrors.awardLevel }}</span>
      </label>

      <label class="fld">
        <span>获奖日期（可空）</span>
        <input v-model="form.awardedOn" class="inp" type="date" data-testid="honor-awarded-on" />
        <span v-if="fieldErrors.awardedOn" class="err-text">{{ fieldErrors.awardedOn }}</span>
      </label>

      <div class="fld">
        <span>获奖成员</span>
        <div class="member-add">
          <input
            v-model="keyword"
            class="inp grow"
            type="text"
            placeholder="输入姓名 / 用户名后搜索（仅 staff）"
            data-testid="honor-member-keyword"
            @keydown.enter.prevent="onSearch"
          />
          <AppButton
            size="sm"
            :disabled="searching"
            data-testid="honor-member-search"
            @click="onSearch"
          >
            {{ searching ? "搜索中…" : "搜索" }}
          </AppButton>
        </div>
        <p v-if="searchError" class="err-text" data-testid="honor-member-error">
          {{ searchError }}
        </p>
        <div v-if="results.length > 0" class="results">
          <button
            v-for="user in results"
            :key="user.id"
            type="button"
            class="result"
            :disabled="form.memberUserIds.includes(user.id)"
            data-testid="honor-member-result"
            @click="addMember(user)"
          >
            {{ user.name }} <span class="muted">@{{ user.username }}</span>
          </button>
        </div>
        <div v-if="memberRows.length > 0" class="selected">
          <span
            v-for="member in memberRows"
            :key="member.id"
            class="selected-item"
            :title="member.id"
          >
            {{ member.name }}
            <button
              type="button"
              class="remove"
              :aria-label="'移除成员 ' + member.name"
              @click="removeMember(member.id)"
            >
              ×
            </button>
          </span>
        </div>
        <span v-else class="muted">尚未选择成员（可留空）</span>
      </div>

      <div class="fld">
        <span>证书图片（可空）</span>
        <CoverUploader
          v-model="form.certificateAssetId"
          label="证书图片"
          variant="certificate"
          hint="支持 JPG / PNG / WebP，不超过 2MB。"
        />
      </div>

      <label class="fld">
        <span>关联荣誉长文 ID（可空）</span>
        <input
          v-model="form.articleId"
          class="inp mono"
          type="text"
          placeholder="从荣誉长文详情地址 /culture/<id> 复制 UUID"
          data-testid="honor-article-id"
        />
        <span class="hint-text">
          HONOR 长文不在普通列表展示；先由管理员 / 教师在投稿页（栏目选「荣誉长文」）创建，
          再把详情地址里的 UUID 填到这里。留空表示不关联。
        </span>
        <span v-if="fieldErrors.articleId" class="err-text" data-testid="honor-article-error">
          {{ fieldErrors.articleId }}
        </span>
      </label>

      <label class="fld">
        <span>外部链接（可空）</span>
        <input
          v-model="form.link"
          class="inp"
          type="url"
          maxlength="512"
          placeholder="https://…（赛事公告等）"
          data-testid="honor-link"
        />
        <span v-if="fieldErrors.link" class="err-text">{{ fieldErrors.link }}</span>
      </label>

      <p v-if="serverError" class="err-text" data-testid="honor-server-error">{{ serverError }}</p>
      <p v-if="clientError" class="err-text" data-testid="honor-client-error">{{ clientError }}</p>
    </div>

    <template #footer>
      <AppButton size="sm" :disabled="submitting" @click="onClose">取消</AppButton>
      <AppButton
        size="sm"
        variant="primary"
        :disabled="submitting"
        data-testid="honor-submit"
        @click="onSubmit"
      >
        {{ submitting ? "保存中…" : honor ? "保存修改" : "新增荣誉" }}
      </AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 荣誉表单（新增 / 编辑）。
 *
 * 成员通过 GET /api/users?keyword= 搜索选择（仅 staff；学生 403 会显示人话）；
 * 关联长文没有「列出 HONOR 文章」的契约接口，因此手填 UUID 并做形状校验，
 * 目标不存在时由后端 422 透出（见 HonorWallPage 的错误映射）。
 */
import { reactive, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import { problemMessage } from "@/shared/api/problem"
import CoverUploader from "./CoverUploader.vue"
import {
  emptyCultureHonorForm,
  validateCultureHonorForm,
  type CultureHonorFormErrors,
  type CultureHonorFormValues,
} from "../validation"
import {
  searchCultureUsers,
  type CultureHonor,
  type CultureHonorCreateRequest,
  type CultureUser,
} from "../api"

const props = withDefaults(
  defineProps<{
    open: boolean
    honor?: CultureHonor | null
    submitting?: boolean
    serverError?: string
  }>(),
  { honor: null, submitting: false, serverError: "" },
)

const emit = defineEmits<{
  close: []
  submit: [payload: CultureHonorCreateRequest]
}>()

interface MemberRow {
  id: string
  name: string
}

const form = reactive<CultureHonorFormValues>(emptyCultureHonorForm())
const memberRows = ref<MemberRow[]>([])
const fieldErrors = ref<CultureHonorFormErrors>({})
const clientError = ref("")

const keyword = ref("")
const searching = ref(false)
const searchError = ref("")
const results = ref<CultureUser[]>([])

const resetFromHonor = (): void => {
  fieldErrors.value = {}
  clientError.value = ""
  keyword.value = ""
  results.value = []
  searchError.value = ""
  if (!props.honor) {
    Object.assign(form, emptyCultureHonorForm())
    memberRows.value = []
    return
  }
  form.contestName = props.honor.contest_name
  form.awardLevel = props.honor.award_level
  form.awardedOn = props.honor.awarded_on ?? ""
  form.memberUserIds = props.honor.member_user_ids.slice()
  memberRows.value = props.honor.members.map((member) => ({
    id: member.user_id,
    name: member.name ?? "未知用户",
  }))
  form.certificateAssetId = props.honor.certificate_asset_id
  form.articleId = props.honor.article_id ?? ""
  form.link = props.honor.link ?? ""
}

watch(
  () => props.open,
  (open) => {
    if (open) resetFromHonor()
  },
  { immediate: true },
)

const onSearch = async (): Promise<void> => {
  const value = keyword.value.trim()
  if (!value) {
    searchError.value = "请输入姓名或用户名"
    return
  }
  searching.value = true
  searchError.value = ""
  const result = await searchCultureUsers(value)
  searching.value = false
  if (result.problem) {
    searchError.value = problemMessage(result.problem)
    results.value = []
    return
  }
  results.value = result.data ?? []
  if (results.value.length === 0) searchError.value = "没有找到匹配的用户"
}

const addMember = (user: CultureUser): void => {
  if (form.memberUserIds.includes(user.id)) return
  form.memberUserIds = [...form.memberUserIds, user.id]
  memberRows.value = [
    ...memberRows.value,
    { id: user.id, name: user.name || user.username || user.id },
  ]
}

const removeMember = (id: string): void => {
  form.memberUserIds = form.memberUserIds.filter((item) => item !== id)
  memberRows.value = memberRows.value.filter((item) => item.id !== id)
}

const onClose = (): void => {
  if (props.submitting) return
  emit("close")
}

const onSubmit = (): void => {
  if (props.submitting) return
  clientError.value = ""
  fieldErrors.value = validateCultureHonorForm(form)
  if (Object.keys(fieldErrors.value).length > 0) return
  emit("submit", {
    contest_name: form.contestName.trim(),
    award_level: form.awardLevel.trim(),
    member_user_ids: form.memberUserIds.slice(),
    awarded_on: form.awardedOn.trim() || null,
    certificate_asset_id: form.certificateAssetId,
    article_id: form.articleId.trim() || null,
    link: form.link.trim() || null,
  })
}
</script>

<style scoped>
.honor-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 4px;
}

.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 0;
}

.member-add {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.grow {
  flex: 1 1 200px;
}

.results {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.result {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 0 10px;
  min-height: 28px;
  border: 1px solid var(--line);
  border-radius: var(--r-pill);
  background: var(--card-2);
  color: var(--ink-2);
  font-family: var(--font);
  font-size: 12px;
  cursor: pointer;
}

.result:hover:not(:disabled) {
  border-color: var(--accent);
  color: var(--accent);
}

.result:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.selected {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.selected-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 0 4px 0 10px;
  min-height: 26px;
  border-radius: var(--r-pill);
  border: 1px solid var(--line);
  background: var(--card);
  color: var(--ink-2);
  font-size: 12px;
}

.remove {
  width: 18px;
  height: 18px;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--ink-3);
  font-size: 14px;
  line-height: 18px;
  padding: 0;
  cursor: pointer;
}

.remove:hover {
  color: var(--bad);
  background: var(--bad-soft);
}

.hint-text {
  font-size: 12px;
  color: var(--ink-3);
  line-height: 18px;
}

.err-text {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
  line-height: 18px;
}

.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
