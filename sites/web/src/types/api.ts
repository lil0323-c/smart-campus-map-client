// 接口通用信封类型，所有业务域共用；各域的 params/result 类型见 types/ 下对应文件

/** 统一响应体 */
export interface ApiResponse<T> {
  /** 状态码，与 HTTP 状态码一致 */
  code: number;
  /** 提示信息 */
  message: string;
  /** 业务数据 */
  data: T;
}
