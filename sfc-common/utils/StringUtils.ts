export interface RandomStrOption {
  /**
   * 是否带数字
   */
  withNumber: boolean
}

export namespace StringUtils {
  

  /**
   * 判断输入的字符串是否为有效的邮箱格式
   * @param {String} email 待验证的邮箱地址
   */
  export function isEmail(email: string) {
    return email.match(/^\w+([-+.]\w+)*@\w+([-.]\w+)*\.\w+([-.]\w+)*$/) != null
  }
  /**
   * 取随机字符串
   * @param {Number} len 字符长度
   * @param {RandomStrOption} opt 选项
   * @return {String}
   */
  export function getRandomStr(len: number, opt?: RandomStrOption) {
    let pattern = 'QWERTYUIOPASDFGHJKLZXCVBNMqwertyuiopasdfghjklzxcvbnm'
    if (opt !== undefined && opt.withNumber == true) {
      pattern += '1234567890'
    }
    let res = ''
    for (let i = 0; i < len; i++) {
      const index = (Math.random() * 10000) % pattern.length
      res += pattern.charAt(index)
    }
    return res
  }
  /**
   * 生成分享文本
   * @param {Object} shareInfo 分享信息对象
   * @returns {String}
   */
  export function generateShareText(shareInfo: any) {
    let res = `呐呐呐(。・∀・)ノ，我用咸鱼云向你分享了文件：${shareInfo.name}\n链接：${generateShareLink(shareInfo)}`
    if (shareInfo.needExtractCode) res += `\n提取码：${shareInfo.extractCode}\n`
    return res
  }
  /**
   * 生成分享链接
   * @param {Object} shareInfo 分享信息对象
   * @returns {String}
   */
  export function generateShareLink(shareInfo: any) {
    return `${location.origin}/#/s/${shareInfo.id}/${shareInfo.verification}`
  }
  /**
   * 对URL字符串的每个节点进行一次URL编码转换
   * @param {String} input 表示资源路径的字符串
   */
  export function encodeURLPath(input: string) {
    return input.split('/').map(e => encodeURIComponent(e)).join('/').replace(/\/\/+/g, '/')
  }
  /**
   * 将多个路径拼接为一个路径（自动添加/或不添加/）
   * @param  {...String} path 待拼接的路径
   */
  export function appendPath(...path: string[]) {
    let res = ''
    path.forEach(e => {
      if (res.length == 0) {
        res += e
        return
      }
      if (res.endsWith('/')) {
        if (e.startsWith('/')) {
          res += e.substring(1)
        } else {
          res += e
        }
      } else if (e.startsWith('/')) {
        res += e
      } else {
        res += ('/' + e)
      }
    })
    return res
  }

  /**
   * 规范化文件路径：折叠重复斜杠、保证前导斜杠、去除末尾斜杠，空路径视为 /
   * @param path 原始路径
   * @returns 规范化后的路径
   */
  export function normalizePath(path: string) {
    let normalized = (path || '').replace(/\/+/g, '/')
    if (!normalized.startsWith('/')) {
      normalized = '/' + normalized
    }
    if (normalized.length > 1 && normalized.endsWith('/')) {
      normalized = normalized.slice(0, -1)
    }
    return normalized
  }

  /**
   * 判断 childPath 是否等于 parentPath 或位于 parentPath 的子目录下
   * @param parentPath 父路径
   * @param childPath 子路径
   * @returns 是否为同一路径或父子路径关系
   */
  export function isSameOrParentPath(parentPath: string, childPath: string) {
    const parent = normalizePath(parentPath)
    const child = normalizePath(childPath)
    // 根路径是所有路径的祖先
    if (parent === '/') {
      return true
    }
    // 按路径段匹配，避免 /a 误匹配 /ab
    return child === parent || child.startsWith(parent + '/')
  }

  /**
   * 在一个基础路径上解析一个相对路径，返回解析后的结果。
   * 如：basePath: /a/b/c pattern: ../../123 结果为: /a/123
   * @param basePath 基础路径
   * @param pattern 待解析路径
   */
  export function resolveUrlRelativePath(basePath: string, pattern: string) {
    const pathArr = basePath.split('/').filter(e => e.length)
    if (basePath.startsWith('/')) {
      pathArr.unshift('')
    }
    const patternArr = pattern.replaceAll(/^\.\//g, '/')
      .replaceAll(/\/\.\//g,'/')
      .split('/')
    patternArr.forEach(node => {
      if (!node.length) {
        return
      }
      if (node == '..') {
        if (pathArr.length) {
          pathArr.pop()
        }
      } else {
        pathArr.push(node)
      }
    })
    return pathArr.join('/')
  }

  /**
   * 安全地转换json，允许空字符串转为空对象
   * @param json json字符串
   */
  export function parseJSON(json?: string) {
    if (!json || json.length == 0) {
      return {}
    } else {
      return JSON.parse(json)
    }
  }
  /**
   * 只对URL的路径进行URL解码
   * @param {String} url 完整URL
   */
  export function decodeURLPath(url: string) {
    const i = url.indexOf('?')
    let qs = ''
    let path = url
    if (i != -1) {
      qs = decodeURIComponent(url.substring(i))
      path = url.substring(0, i)
    }
    const u = new URL(url)
    path = u.pathname.split('/').map(e => decodeURIComponent(e)).join('/')
    let host = u.hostname
    const protocol = u.protocol
    const port = u.port
    if (port != '80' && port != '443') {
      host = host + ':' + port
    }
    return protocol + '//' + host + path + qs
  }
}