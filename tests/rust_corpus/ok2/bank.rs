#[derive(Debug)]
struct Acct{ bal:i64 }
impl Acct{ fn withdraw(&mut self,n:i64)->Result<i64,String>{ if n>self.bal { Err(format!("need {} more", n-self.bal)) } else { self.bal-=n; Ok(self.bal) } } }
fn main(){ let mut a=Acct{bal:50}; println!("{:?}", a.withdraw(20)); println!("{:?}", a.withdraw(100)); println!("{:?}", a); }