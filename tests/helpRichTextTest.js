import {describe,it,expect,vi,afterEach} from 'vitest'
import * as vue from 'vue'
import {flushPromises} from '@vue/test-utils'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {loadPageSetup} from './helpers/sfcHarness.js'
import * as formatter from '@/subPackages/content/utils/helpRichText.js'

const runtime=readFileSync(resolve('node_modules/@dcloudio/uni-h5/dist-x/uni-h5.es.js'),'utf8')
const start=runtime.indexOf('var startTag = /^<'),end=runtime.indexOf('const scripts = {};',start)
if(start<0||end<0)throw Error('找不到安装版本的严格富文本解析器')
const parse=new Function(runtime.slice(start,end)+';return HTMLParser')()
function nodes(html){const result=[];parse(html,{start(name,attrs){result.push({name,...Object.fromEntries(attrs.map(a=>[a.name,a.value]))})}});return result}
const deferred=()=>{let resolve;const promise=new Promise(yes=>resolve=yes);return {promise,resolve}}
const pages=[]
afterEach(()=>{pages.splice(0).forEach(p=>p.stop());vi.unstubAllGlobals()})
async function render(overrides={},props={}){
  vi.stubGlobal('uni',{getSystemInfoSync:()=>({uniPlatform:'app'})})
  const cache={getCachedResource:vi.fn(async url=>url),getCachedResourcePath:()=>'',isWebResourcePlatform:()=>false,...overrides}
  const page=await loadPageSetup('subPackages/content/components/HelpRichText.vue',async id=>{
    if(id==='vue')return vue
    if(id.includes('utils/helpRichText'))return formatter
    if(id.includes('resourceCache'))return cache
    return {default:{}}
  },{html:'<p>步骤</p><img src="https://cdn.example.test/step.png?v=2&amp;sign=abc" />',text:'步骤',active:true,...props})
  pages.push(page);return {...page,cache}
}

describe('帮助图文的原生兼容与图片缓存',()=>{
  it('旧纯文字含标签也只作为文字，换行保留',()=>{
    const html=formatter.formatHelpRichText('', '<script>文字</script>\n第二步')
    expect(html).toContain('&lt;script&gt;');expect(html).toContain('<br>');expect(nodes(html).some(n=>n.name==='script')).toBe(false)
  })
  it('真实UniApp严格解析图文，图片自闭合和签名保持，关键样式内联',()=>{
    const html=formatter.formatHelpRichText('<h2>第一步</h2><p style="color:#a82624">提交<strong>订单</strong></p><img src="https://cdn.example.test/a.png?v=3&amp;sign=abc" width="9000"/>','')
    const list=nodes(html),image=list.find(n=>n.name==='img')
    expect(image.src).toBe('https://cdn.example.test/a.png?v=3&amp;sign=abc');expect(image.style).toContain('width:100%');expect(image.width).toBeUndefined()
    expect(list.find(n=>n.name==='h2').style).toContain('font-size:21px');expect(list.find(n=>n.name==='p').style).toContain('line-height:1.85')
    expect(html).not.toMatch(/\/\s+style=/)
  })
  it('HTML实体只在下载地址边界解码，版本和签名不改写',()=>{
    const url='https://cdn.example.test/a.png?v=2&sign=abc&t=123'
    expect(formatter.decodeHelpImageSource(formatter.escapeHelpImageSource(url))).toBe(url)
  })
  it('APP缓存命中立即显示，实际下载请求保留签名且不含HTML实体',async()=>{
    const pending=deferred()
    const f=await render({getCachedResourcePath:()=> '_doc/cached.png',getCachedResource:vi.fn(()=>pending.promise)})
    expect(f.bindings.renderedContent.value).toContain('_doc/cached.png')
    expect(f.cache.getCachedResource).toHaveBeenCalledWith('https://cdn.example.test/step.png?v=2&sign=abc',{kind:'image'})
    pending.resolve('_doc/cached.png');await flushPromises();expect(f.bindings.renderedContent.value).toContain('_doc/cached.png')
  })
  it('切换正文或隐藏后旧图片不能覆盖新内容',async()=>{
    const slow=deferred();const f=await render({getCachedResource:vi.fn().mockReturnValueOnce(slow.promise).mockResolvedValue('_doc/new.png')})
    f.props.html='<p>新步骤</p><img src="https://cdn.example.test/new.png" />';await flushPromises()
    expect(f.bindings.renderedContent.value).toContain('_doc/new.png')
    slow.resolve('_doc/old.png');await flushPromises();expect(f.bindings.renderedContent.value).not.toContain('_doc/old.png')
    f.props.active=false;await vue.nextTick();expect(f.bindings.renderedContent.value).toContain('新步骤')
  })
  it('H5和小程序保留网络图片，不调用APP文件缓存',async()=>{
    const f=await render({isWebResourcePlatform:()=>true});await flushPromises();expect(f.cache.getCachedResource).not.toHaveBeenCalled();expect(f.bindings.renderedContent.value).toContain('https://cdn.example.test')
    f.stop();vi.stubGlobal('uni',{getSystemInfoSync:()=>({uniPlatform:'mp-weixin'})})
    const mp=await render({isWebResourcePlatform:()=>false},{active:false});vi.stubGlobal('uni',{getSystemInfoSync:()=>({uniPlatform:'mp-weixin'})});mp.props.active=true;await flushPromises();expect(mp.cache.getCachedResource).not.toHaveBeenCalled()
  })
})
