import json,numpy as np
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.metrics import roc_auc_score
data=json.load(open('.lab/features.json'))
x=np.array([r[3] for r in data])
y=np.array([r[1] for r in data])
g=np.array([r[0] for r in data])
model=GradientBoostingClassifier(n_estimators=100,max_depth=3,min_samples_leaf=35,random_state=42,subsample=0.85)
model.fit(x[g=='train'],y[g=='train'])
score=model.predict_proba(x)[:,1]
test=g=='test'
print('auc',roc_auc_score(y[test],score[test]))
for name in ['test','hat0','hat4','hat8']:
 for label in [0,1]:
  z=score[(g==name)&(y==label)]
  if len(z):print(name,label,len(z),sum(z>=.9),sum(z<=.1))
def node(t,i=0):
 if t.children_left[i]==-1:return round(t.value[i,0,0]*model.learning_rate,8)
 return [int(t.feature[i]),round(float(t.threshold[i]),9),node(t,t.children_left[i]),node(t,t.children_right[i])]
with open('src/english.json','w') as f:json.dump({'bias':float(model._raw_predict_init(x[:1])[0,0]),'trees':[node(a[0].tree_) for a in model.estimators_]},f,separators=(',',':'))
