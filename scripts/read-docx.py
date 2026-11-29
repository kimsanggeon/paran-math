# -*- coding: utf-8 -*-
"""docx 본문을 문단/표 구조를 살려 텍스트로 추출 (읽기 전용)"""
import sys, zipfile, re

path = sys.argv[1]
xml = zipfile.ZipFile(path).read('word/document.xml').decode('utf-8', 'ignore')

# 구조 경계를 안전한 토큰으로 치환한 뒤, 나머지 태그는 전부 제거
xml = re.sub(r'<w:tbl\b[^>]*>', '\x01TABLE\x02', xml)
xml = xml.replace('</w:tbl>', '\x01/TABLE\x02')
xml = xml.replace('</w:tr>', '\x01ROW\x02')
xml = xml.replace('</w:tc>', '\x01CELL\x02')
xml = re.sub(r'</w:p>', '\x01P\x02', xml)
xml = re.sub(r'<w:br\b[^>]*/?>', '\x01P\x02', xml)
# w:t 내용만 보존
xml = re.sub(r'<w:t\b[^>]*>', '\x03', xml)
xml = xml.replace('</w:t>', '\x04')
xml = re.sub(r'<[^>]+>', '', xml)          # 남은 모든 태그 제거
# \x03...\x04 밖의 잡텍스트 제거
kept = []
for chunk in re.split(r'(\x03.*?\x04)', xml, flags=re.S):
    if chunk.startswith('\x03'):
        kept.append(chunk[1:-1])
    else:
        kept.append(''.join(c for c in chunk if c in '\x01\x02/PROWCELLTABLE' ) if False else re.sub(r'[^\x01\x02]', '', chunk).join(['','']) or re.sub(r'[^\x01\x02A-Z/]', '', chunk))
text = ''.join(kept)
text = (text.replace('\x01/TABLE\x02', '\n[표 끝]\n').replace('\x01TABLE\x02', '\n[표 시작]\n')
            .replace('\x01ROW\x02', '\n').replace('\x01CELL\x02', ' | ').replace('\x01P\x02', '\n'))
text = text.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"')
text = re.sub(r'[ \t]+', ' ', text)
lines = [re.sub(r'\s*\|\s*$', '', l).strip() for l in text.split('\n')]
print('\n'.join(l for l in lines if l))
