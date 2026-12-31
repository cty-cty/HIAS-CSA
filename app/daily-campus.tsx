import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  GraduationCap,
  Mail,
  Library,
  Mic,
  School,
  BookOpen,
  Smartphone,
} from 'lucide-react';
const links = [
  [
    GraduationCap,
    '教务与选课',
    '国科大信息门户 SEP',
    'https://sep.ucas.ac.cn/',
  ],
  [Mail, '学校邮箱', '中国科学院邮件系统', 'https://mail.cstnet.cn/'],
  [School, '学生服务', '一站式服务平台', 'https://onestop.ucas.ac.cn/'],
  [
    Mic,
    '讲座论坛',
    '国科大学术活动',
    'https://www.ucas.ac.cn/xyshq/jzlt/index.htm',
  ],
  [Library, '图书馆', '校外资源访问', 'https://libvpn.ucas.ac.cn/'],
  [BookOpen, '文献检索', 'Web of Science', 'https://www.webofscience.com/'],
] as const;
export function Campus() {
  const [ready, setReady] = useState(false),
    [online, setOnline] = useState(navigator.onLine);
  const file = location.protocol === 'file:';
  useEffect(() => {
    let live = true;
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    if (!file && 'serviceWorker' in navigator)
      navigator.serviceWorker.ready
        .then(async (registration) => {
          const cache = await caches.open('hias-journey-v1');
          if (live && (await cache.match(registration.scope))) setReady(true);
        })
        .catch(() => {});
    return () => {
      live = false;
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [file]);
  return (
    <section className="panel daily-campus">
      <h2>校园服务</h2>
      <p>
        {online
          ? '在新页面打开，部分服务需登录学校账号。'
          : '当前离线，恢复网络后可访问外部网站。'}
      </p>
      <section className="service-groups">
        {(['教务与办事', '讲座与研究'] as const).map((name, index) => (
          <section key={name}>
            <h3>{name}</h3>
            {links
              .slice(index * 3, index * 3 + 3)
              .map(([Icon, title, sub, url]) => (
                <a key={url} href={url} target="_blank" rel="noreferrer">
                  <i>
                    <Icon size={21} />
                  </i>
                  <span>
                    <strong>{title}</strong>
                    <small>{sub}</small>
                  </span>
                  <ArrowUpRight size={17} />
                </a>
              ))}
          </section>
        ))}{' '}
      </section>
      <aside>
        <strong>
          <Smartphone size={18} />
          {file
            ? '本地离线版'
            : ready
              ? '工作台可离线使用'
              : '离线缓存尚未就绪'}
        </strong>
        <p>
          {file
            ? '保留此文件即可离线打开。'
            : '在浏览器菜单或分享菜单中选择「添加到主屏幕」。首次从主屏幕打开时请联网。'}
          课表和待办保存在当前浏览器，换设备前请导出备份。
        </p>
      </aside>
    </section>
  );
}
