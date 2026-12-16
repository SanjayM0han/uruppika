import os
P=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'web','index.html')
s=open(P,encoding='utf-8').read()
def rep(old,new,count=1):
    global s
    n=s.count(old)
    assert n>=1, 'MISSING: '+old[:100]
    assert count==0 or n==count, 'COUNT %d: %s'%(n,old[:100])
    s=s.replace(old,new)
def block(start,end,new):
    global s
    a=s.index('\n'+start)+1
    b=s.index('\n'+end,a)+1
    s=s[:a]+new+s[b:]
def save():
    open(P,'w',encoding='utf-8').write(s)
