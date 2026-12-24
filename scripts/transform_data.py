#!/usr/bin/env python3
"""Convert a raw getdata JSON output into the site's data/a-share.json.

Usage:
    python3 scripts/transform_data.py <raw-getdata.json> [output.json]

Accepted input shapes:
    {"data": {"indices": [...]}}   (artifact action result wrapper)
    {"indices": [...]}             (bare payload)
    [...]                          (bare list of indices)

Each index needs: code, name, points[] with date/close/cost/value.
Output points are sorted by date and rounded (close/cost: 2dp, value: 6dp).
Only the three A-share indices are kept, in a fixed display order.
"""

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

EXPECTED = [
    ("sh000001", "上证指数"),
    ("sz399006", "创业板指"),
    ("sh000688", "科创50"),
]


def extract_indices(raw):
    if isinstance(raw, list):
        return raw
    if isinstance(raw, dict):
        if isinstance(raw.get("indices"), list):
            return raw["indices"]
        data = raw.get("data")
        if isinstance(data, dict) and isinstance(data.get("indices"), list):
            return data["indices"]
    raise ValueError("input JSON does not contain an indices list")


def transform(raw):
    by_code = {idx.get("code"): idx for idx in extract_indices(raw)}
    indices = []
    latest_date = None
    for code, fallback_name in EXPECTED:
        src = by_code.get(code)
        if not src:
            raise ValueError(f"missing index {code} in input")
        points = []
        for p in src.get("points", []):
            points.append(
                {
                    "date": str(p["date"]),
                    "close": round(float(p["close"]), 2),
                    "cost": round(float(p["cost"]), 2),
                    "value": round(float(p["value"]), 6),
                }
            )
        points.sort(key=lambda p: p["date"])
        if not points:
            raise ValueError(f"index {code} has no points")
        latest = points[-1]
        if latest_date is None or latest["date"] > latest_date:
            latest_date = latest["date"]
        indices.append(
            {
                "code": code,
                "name": src.get("name") or fallback_name,
                "count": len(points),
                "firstDate": points[0]["date"],
                "latest": latest,
                "points": points,
            }
        )
    return {
        "meta": {
            "title": "长期未实现盈亏 · 中国A股",
            "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "latestDate": latest_date,
            "methodology": (
                "长期成本 = 155–1250 个交易日前窗口内的成交量加权平均收盘价；"
                "指标 =（收盘价 − 长期成本）/ 收盘价。为代理估算，"
                "不是实际持仓成本，也不是官方 NUPL。"
            ),
            "source": "指数收盘与成交量数据来自腾讯行情，新浪财经为备用源；A股交易日收盘后更新。",
        },
        "indices": indices,
    }


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 2
    raw_path = Path(argv[1])
    out_path = Path(argv[2]) if len(argv) > 2 else Path("data/a-share.json")
    raw = json.loads(raw_path.read_text(encoding="utf-8"))
    result = transform(raw)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    for idx in result["indices"]:
        latest = idx["latest"]
        print(
            f"{idx['code']} {idx['name']}: {idx['count']} points, "
            f"latest {latest['date']} value={latest['value']:+.4f} close={latest['close']:.2f}"
        )
    print(f"wrote {out_path} (latestDate={result['meta']['latestDate']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
