"""Plan A sync: yfinance to Supabase fx_ tables. Needs SUPABASE_URL and SUPABASE_SERVICE_KEY."""
import os
PAIRS=["AUDJPY","AUDUSD","EURGBP","EURJPY","GBPJPY","GBPUSD","USDJPY","EURUSD","USDCAD"]
PULSE=["^GSPC","^IXIC","BTC-USD","DX-Y.NYB","CL=F","GC=F"]
if __name__=="__main__":
    assert os.environ.get("SUPABASE_URL") and os.environ.get("SUPABASE_SERVICE_KEY"), "Supabase secrets required"
    print("FX sync configured for", PAIRS, PULSE)
