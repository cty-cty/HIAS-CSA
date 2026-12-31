import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {Search,X,ArrowUpRight,Image as Picture} from 'lucide-react'
import {courseSearch} from './section-groups'
import type {Course} from './course-explorer'

export type Destination='courses'|'guide'|'data'|'timetable'|'exams'|'notice'|'today'
const pages:[Destination,string][]=[['today','今日工作台'],['courses','课程目录'],['timetable','我的课表'],['guide','培养进度'],['exams','考核分布'],['notice','选课须知'],['data','数据管理']]
export function Finder({courses,run}:{courses:Course[];run:(page:Destination,query?:string)=>void}){
 const [open,setOpen]=useState(false),[text,setText]=useState('')
 const ref=useRef<HTMLDialogElement>(null)
 function launch(){setText('');setOpen(true)}
 useEffect(()=>{
 const key=(e:KeyboardEvent)=>{
 if(e.isComposing||e.altKey||e.defaultPrevented||!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='k')return
 e.preventDefault()
 if(document.querySelector('dialog[open],[role="dialog"]:not([hidden]),[role="alertdialog"]'))return
 launch()
 }
 window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)
 },[])
 useEffect(()=>{if(open){ref.current?.showModal();ref.current?.querySelector('input')?.focus()}},[open])
 const matches=text.trim()?courses.filter(courseSearch(text)):[]
 const jumps=pages.filter(([,title])=>title.includes(text.trim()))
 function choose(page:Destination,q?:string){ref.current?.close();setOpen(false);run(page,q)}
 return <><button className="jk" type="button" aria-label="快速搜索与跳转" aria-keyshortcuts="Meta+k Control+k" onClick={launch}><Search size={17}/><span>快速搜索</span><kbd>⌘ K</kbd></button>
 {open&&createPortal(<dialog className="j-dialog" ref={ref} aria-label="快速搜索与跳转" onClose={()=>setOpen(false)} onKeyDown={e=>{
 if(e.nativeEvent.isComposing||!['ArrowDown','ArrowUp'].includes(e.key))return
 e.preventDefault()
 const nodes=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input,button[data-item]'))
 nodes[(nodes.indexOf(document.activeElement as HTMLElement)+(e.key==='ArrowDown'?1:-1)+nodes.length)%nodes.length]?.focus()
 }}>
 <div className="j-search"><Search size={20}/><input aria-label="搜索课程或页面" type="search" placeholder="课名、教师、星期或页面" value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();if(!matches.length&&jumps.length&&text.trim())choose(jumps[0][0]);else choose('courses',text.trim())}}}/><button aria-label="关闭搜索" onClick={()=>ref.current?.close()}><X size={18}/></button></div>
 <p aria-live="polite">{text.trim()?'当前学期匹配 '+matches.length+' 条课程记录':'输入多个词，用空格分隔。也可以直接跳转。'}</p>
 {text.trim()&&<button data-item="" onClick={()=>choose('courses',text.trim())}>在目录中查找「{text.trim()}」<ArrowUpRight size={16}/></button>}
 {jumps.map(([id,title])=><button key={id} data-item="" onClick={()=>choose(id)}>{title}<ArrowUpRight size={16}/></button>)}
 {matches.slice(0,6).map(c=><button key={c.id} data-item="" onClick={()=>choose('courses',c.code||c.name)}><span>{c.name}<small>{c.teacher} · {c.schedules.map(s=>s.day).join('、')||'待排课'}</small></span><ArrowUpRight size={16}/></button>)}
 </dialog>,document.body)}</>
}
export function CampusArt(){
 const [open,setOpen]=useState(false)
 const ref=useRef<HTMLDialogElement>(null)
 useEffect(()=>{if(open)ref.current?.showModal()},[open])
 return <><button className="j-art" onClick={()=>setOpen(true)} aria-label="查看双浦校园原画"><Picture size={15}/>杭州 · 双浦</button>
 {open&&createPortal(<dialog ref={ref} className="j-dialog j-gallery" onClose={()=>setOpen(false)} aria-label="双浦校园原画"><button onClick={()=>ref.current?.close()} aria-label="关闭原画"><X size={20}/></button><figure aria-label="宋韵青绿，远山与双浦校园中轴线" className="j-landscape"/><p>宋韵青绿　·　杭州双浦校区</p><figure aria-label="双浦雨霁，湖畔建筑与倒影" className="j-rain"/><p>双浦雨霁　·　铜鉴湖畔</p></dialog>,document.body)}</>
}
export function Loading({message}:{message:string}){
return <output className="j-loading" aria-busy="true"><strong>{message}</strong><i/><i/><i/></output>
}
export function Requirements({goals}:{goals:[string,number,number|null|undefined,string][]}){
return <div className="j-requirements">{goals.map(([name,value,target,unit])=><div key={name}><span>{name}</span><b>{value} / {target==null?'待核验':target+' '+unit}</b>{target!=null&&target>0&&<progress aria-label={name} value={Math.min(value,target)} max={target}/>}</div>)}</div>
}
