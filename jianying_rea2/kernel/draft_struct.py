import json
p=r'C:\Users\xinwang\AppData\Local\JianyingPro\User Data\Projects\com.lveditor.draft\批量剪辑视频\draft_info.json'
j=json.load(open(p,encoding='utf-8'))
for k in ('time_marks','relationships','group_container','config','mutable_config','keyframes','free_render_index_mode_on','render_index_track_mode_on'):
    v=j.get(k)
    s=json.dumps(v, ensure_ascii=False)
    print(f'\n--- {k} ---')
    print(s[:600])
