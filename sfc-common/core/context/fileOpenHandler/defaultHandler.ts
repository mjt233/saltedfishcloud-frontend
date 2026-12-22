import SfcUtils from 'sfc-common/utils/SfcUtils'
import { FileOpenHandler } from '../type'
export const browserPreviewHandler: FileOpenHandler = {
  
  icon: 'mdi-earth',
  id: 'default',
  matcher: () => true,
  sort: 1,
  title: '浏览器预览',
  async action(ctx, file) {
    try {
      const url = ctx.getFileUrl(file)
      if (!url) {
        SfcUtils.alert('获取文件' + file.name + '的url失败')
        return
      }
      SfcUtils.openUrl(url)
    } catch (err) {
      SfcUtils.snackbar(err)
    }
  }
}