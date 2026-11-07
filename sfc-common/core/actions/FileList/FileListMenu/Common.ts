import { FileOpenHandler } from 'sfc-common/core/context/type'
import { VBtn } from 'vuetify/components'
import { SfcUtils } from 'sfc-common/utils/SfcUtils'
import { FileListContext } from 'sfc-common/model'
import { MenuGroup, MenuItem, getContext } from 'sfc-common/core/context'
import { ShareService } from 'sfc-common/core/serivce/ShareService'
import { CreateLinkForm } from 'sfc-common/components/'
import { h } from 'vue'
import type { FileListMenuItem } from './type'

const commonGroup: MenuGroup<FileListContext, FileListMenuItem> = {

  id: 'common',
  name: '通用功能',
  items: [
    {
      id: 'download',
      title: '下载',
      icon: 'mdi-download',
      action(ctx) {
        const url = ctx.getFileUrl(ctx.selectFileList[0])
        if (!url) {
          SfcUtils.snackbar('无法获取文件url')
          return
        }
        const u = new URL(url)
        if(!u.searchParams.has('download')) {
          u.searchParams.set('download', '1')
        }
        window.open(u, '_blank')
      },
      renderOn(ctx) {
        return ctx.selectFileList && ctx.selectFileList.length == 1 && !ctx.selectFileList[0].dir
      }
    },
    {
      id: 'refresh',
      title: '刷新',
      async action(ctx) {
        return await ctx.modelHandler.refresh()
      },
      icon: 'mdi-refresh',
      hideOnToolBar: true
    },
    {
      id: 'share',
      title: '分享',
      icon: 'mdi-share-variant',
      action(ctx) {
        ShareService.createShare({
          name: ctx.selectFileList[0].name,
          uid: ctx.uid,
          path: ctx.path
        })
      },
      renderOn(ctx) {
        return ctx.uid != 0 && !ctx.readonly && ctx.selectFileList && ctx.selectFileList.length == 1
      }
    },
    {
      id: 'create-link',
      title: '生成链接',
      icon: 'mdi-link-variant',
      renderOn(ctx) {
        return ctx.selectFileList && ctx.selectFileList.length == 1 && !ctx.selectFileList[0].dir
      },
      action(ctx) {
        const inst = SfcUtils.openComponentDialog(CreateLinkForm, {
          props: {
            fileName: ctx.selectFileList[0].name,
            uid: ctx.uid,
            path: ctx.path,
            md5: ctx.selectFileList[0].md5
          },
          title: '生成下载直链',
          async onConfirm() {
            const submitResult = await inst.getInstAsForm().submit()
            if (submitResult.success) {
              const url = submitResult.data as any as string
              const inst2 = SfcUtils.openComponentDialog('a',{
                props: {
                  text: url,
                  class: 'link break-text',
                  target: '_blank',
                  href: url
                },
                title: '生成成功',
                showConfirm: false,
                showCancel: false,
                footer: () => [
                  h(VBtn, { color: 'primary', 'onClick': () => { SfcUtils.copyToClipboard(url); SfcUtils.snackbar('复制成功')} } ,() => '复制'),
                  h(VBtn, { color: 'primary', 'onClick': () => { inst2.close() } } ,() => '取消')
                ]
              })
              return true   
            } else {
              return false
            }
          }
        })
      }
    },
    {
      id: 'open-as',
      title: '打开方式',
      icon: 'mdi-dots-horizontal',
      subItems: (ctx) => {
        const file = ctx.selectFileList[0]
        const items = getContext().fileOpenHandler.value.map(handler => {
          return {
            id: `open-as-${handler.id}`,
            title: handler.title,
            renderOn: () => handler.matcher(ctx, file),
            action(ctx) {
              handler.action(ctx, file)
            },
            icon: handler.icon
          } as FileListMenuItem
        })
        items.push({
          id: 'open-as-more',
          title: '更多',
          action(ctx) {
            openMore(ctx)
          }
        })
        return [
          {
            id: 'open-as-group',
            renderOn: () => true,
            name: '打开方式',
            items: items
          }
        ]
      },
      renderOn(ctx) {
        return ctx.selectFileList && ctx.selectFileList.length == 1 && !ctx.selectFileList[0].dir
      },
      action(ctx) {
        openMore(ctx)
      },
    }
  ]
}

function openMore(ctx: FileListContext) {
  var file = ctx.selectFileList[0]
  var matched: FileOpenHandler[] = []
  var other: FileOpenHandler[] = []
  getContext().fileOpenHandler.value.forEach(handler => {
    if (handler.matcher(ctx, file)) {
      matched.push(handler)
    } else {
      other.push(handler)
    }
  })
  SfcUtils.openFileOpenSelectorDialog(ctx, ctx.selectFileList[0], {
    handlers: getContext().fileOpenHandler.value,
    handlerGroups: matched.length == 0 ? undefined : [
      {
        name: '推荐',
        handlers: matched
      },
      {
        name: '其他',
        handlers: other
      }
    ]
  })
}

export default commonGroup