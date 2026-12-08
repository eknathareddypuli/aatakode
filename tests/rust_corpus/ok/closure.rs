fn apply<F:Fn(i32)->i32>(f:F,x:i32)->i32{ f(x) }
fn main(){ let k=10; let add=|x| x+k; println!("{}", apply(add,5)); let mut n=0; let mut inc=||{ n+=1; }; inc(); inc(); println!("{}", n); }