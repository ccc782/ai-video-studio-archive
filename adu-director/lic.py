#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""邀请码签发与安装（Ed25519 双令牌，结构同 ADu）。

签发端（你的机器 / 服务器）：
  python lic.py keygen                                 生成签名密钥对
  python lic.py device                                 看本机设备号
  python lic.py policy --days 14 --open editing,media   签全局策略
  python lic.py grant --bind self --days 14            给本机签授权
  python lic.py grant --bind open --days 14 --n 5      签 5 个通用邀请码

客户端（用户机器）：
  python lic.py install-policy <令牌>
  python lic.py redeem <邀请码>                          通用码在本机兑换成绑定授权
  python lic.py install <授权令牌>                       直接装绑定授权
  python lic.py state                                  看状态
  python lic.py gate on|off                            开关强制校验
  python lic.py revoke                                 撤销本机授权
"""
import argparse
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import license as L  # noqa: E402


def show_state(s):
    print(f"设备      {s['device']}")
    print(f"状态      强制={s['enforced']}  门={'开' if s['gate'] else '关'}  "
          f"资格={'有' if s['eligible'] else '无'}")
    print(f"令牌      policy={'有' if s['has_policy'] else '无'}  "
          f"grant={'有' if s['has_grant'] else '无'}")
    if s.get("days_left") is not None:
        print(f"剩余      {s['days_left']} 天（method={s.get('method') or '-'}）")
    if s.get("expired"):
        print("提示      授权已过期")
    if s.get("reason"):
        print(f"原因      {s['reason']}")
    if s.get("openFeatures"):
        print("开放组    " + "、".join(s["openFeatures"]))
    print("能力      " + "  ".join(
        f"{k}={'OK' if L.capability(k, s) else '--'}" for k in L.DOWNSTREAM_FEATURES))


def main():
    ap = argparse.ArgumentParser(prog="lic", description="邀请码签发与安装")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("keygen", help="生成签名密钥对")
    sub.add_parser("device", help="本机设备号")
    sub.add_parser("state", help="本机状态")

    p_pol = sub.add_parser("policy", help="签全局策略")
    p_pol.add_argument("--days", type=int, default=L.DEFAULT_POLICY_DAYS)
    p_pol.add_argument("--gate", default="on", choices=["on", "off"])
    p_pol.add_argument("--open", default="", help="对所有人开放的功能组，逗号分隔")
    p_pol.add_argument("--public-beta-at", dest="pba", default="",
                       help="到此时间戳（秒）后自动全面开放")

    p_gr = sub.add_parser("grant", help="签授权")
    p_gr.add_argument("--bind", default="self", choices=["self", "open"])
    p_gr.add_argument("--device", default="")
    p_gr.add_argument("--days", type=int, default=L.DEFAULT_GRANT_DAYS)
    p_gr.add_argument("--method", default="invite")
    p_gr.add_argument("--n", type=int, default=1)

    p_ip = sub.add_parser("install-policy", help="装策略令牌")
    p_ip.add_argument("token")
    p_ig = sub.add_parser("install", help="装绑定授权")
    p_ig.add_argument("token")
    p_rd = sub.add_parser("redeem", help="兑换通用邀请码")
    p_rd.add_argument("token")

    p_gate = sub.add_parser("gate", help="开关强制校验")
    p_gate.add_argument("state", choices=["on", "off"])

    sub.add_parser("revoke", help="撤销本机授权")

    a = ap.parse_args()

    if a.cmd == "keygen":
        k = L.keygen()
        print(f"kid  {k['kid']}")
        print(f"公钥 {k['public']}")
        print(f"\n私钥在 {L.SIGNING_KEY}（发布时请挪到服务器，别打进安装包）")
        return

    if a.cmd == "device":
        print(L.device_id())
        return

    if a.cmd == "state":
        show_state(L.evaluate())
        return

    if a.cmd == "policy":
        tok = L.mint_policy(a.days, a.gate == "on",
                            a.pba or None,
                            [x for x in a.open.split(",") if x])
        print(tok)
        print(f"\n# 有效期 {a.days} 天 · 门 {'开' if a.gate=='on' else '关'}"
              f" · 开放组 {a.open or '无'}", file=sys.stderr)
        return

    if a.cmd == "grant":
        dev = a.device or (L.device_id() if a.bind == "self" else "")
        for _ in range(max(1, a.n)):
            tok = L.mint_grant(dev, a.days, a.method) if dev else L.mint_invite(a.days, a.method)
            print(tok)
        print(f"\n# {'绑定 ' + dev[:12] + '…' if dev else '通用码，首次激活时绑机器'}"
              f" · {a.days} 天", file=sys.stderr)
        return

    if a.cmd == "install-policy":
        show_state(L.install_policy(a.token))
        return

    if a.cmd == "install":
        show_state(L.install_grant(a.token))
        return

    if a.cmd == "redeem":
        show_state(L.redeem(a.token))
        return

    if a.cmd == "gate":
        L.set_gate(a.state == "on")
        print(f"强制校验已{'开启' if a.state=='on' else '关闭'}")
        return

    if a.cmd == "revoke":
        show_state(L.revoke())
        return


if __name__ == "__main__":
    try:
        main()
    except (ValueError, PermissionError) as e:
        print(f"失败：{e}", file=sys.stderr)
        sys.exit(2)