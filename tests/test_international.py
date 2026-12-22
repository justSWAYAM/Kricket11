import unittest

from career import parse
from international import score


class InternationalTest(unittest.TestCase):
    def test_retirement_runout_and_extras(self):
        def delivery(extra, kind, who):
            return dict(batter="A", non_striker="B", bowler="C", extras=extra,
                        runs=dict(batter=0, extras=1, total=1),
                        wickets=[dict(kind=kind, player_out=who)])

        innings = {"overs":[{"deliveries":[
            delivery({"wides":1}, "run out", "B"),
            dict(delivery({"legbyes":1}, "retired hurt", "A"),non_striker="D")
        ]}]}
        totals, stats = score(innings, {"A","B","C","D"})
        self.assertEqual(totals,(2,2,1))
        self.assertEqual((stats["A"].balls,stats["A"].dismissed),(1,False))
        self.assertEqual((stats["B"].balls,stats["B"].dismissed),(0,True))
        self.assertEqual((stats["C"].conceded,stats["C"].wickets),(1,0))

    def test_international_columns_only(self):
        text = """{{Infobox cricketer
| date = 1 January
| year = 2024
| column1 = [[Test cricket|Test]]
| matches1 = 12
| runs1 = 1,234
| top_score1 = 153[[not out|*]]
| wickets1 = –
| column2 = [[Twenty20|T20]]
| matches2 = 50
| runs2 = 950}}
{{Other box
| date = 3 July 2001
}}"""
        row, = parse(text)
        self.assertEqual(row[0],"Test")
        self.assertEqual(row[1].isoformat(),"2024-01-01")
        self.assertEqual(row[3],1234)
        self.assertEqual(row[5:7],(153,True))
        self.assertIsNone(row[9])
        self.assertEqual(list(parse(text.replace("2024",""))),[])


if __name__=="__main__":
    unittest.main()
